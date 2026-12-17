import { Router } from 'express';
import { z } from 'zod';
import { q, h, body, uuid, tx, audit, AppError, notFound, forbidden } from '../lib/core.js';
import { role } from '../lib/auth.js';
import { courseFor, manageCourse, enrollmentFor, progressOf, maybeCertify } from '../lib/learning.js';
import { grade, type Question } from '../lib/python.js';

export const work = Router();

async function assessmentFor(req: any) {
  const [a] = await q('SELECT * FROM assessments WHERE id=$1', [uuid(req.params.id)]);
  if (!a) throw notFound('Assessment');
  const e = await enrollmentFor(req.user, a.course_id);
  const p = await progressOf(e.id, a.course_id);
  if (p.done < p.total) throw forbidden('Complete all lessons before the assessment', 'NOT_ELIGIBLE');
  return { a, e };
}
const latest = async (id: string) => (await q<{ id: string; questions: Question[] }>('SELECT id,questions FROM assessment_versions WHERE assessment_id=$1 ORDER BY version DESC LIMIT 1', [id]))[0]!;

work.get('/assessments/:id', role('learner'), h(async (req, res) => {
  const { a } = await assessmentFor(req);
  const v = await latest(a.id);
  res.json({ id: a.id, title: a.title, courseId: a.course_id, passMark: a.pass_mark, versionId: v.id, questions: v.questions.map(({ answer, ...rest }) => rest) });
}));

work.post('/assessments/:id/attempts', role('learner'), h(async (req, res) => {
  const b = body(z.object({ versionId: z.uuid(), answers: z.record(z.string(), z.number().int().min(0).max(20)) }), req);
  const key = z.string().min(8).max(80).parse(req.get('idempotency-key'));
  const { a, e } = await assessmentFor(req);
  const [v] = await q('SELECT id,questions FROM assessment_versions WHERE id=$1 AND assessment_id=$2', [b.versionId, a.id]);
  if (!v || v.id !== (await latest(a.id)).id) throw new AppError(409, 'VERSION_CHANGED', 'The assessment changed. Reload and try again');
  const score = await grade(v.questions, b.answers);
  const result = await tx(async (db) => {
    await db.query('SELECT 1 FROM enrollments WHERE id=$1 FOR UPDATE', [e.id]); // parallel submits queue here
    const { rows: [same] } = await db.query('SELECT number,score,passed FROM attempts WHERE enrollment_id=$1 AND idempotency_key=$2', [e.id, key]);
    if (same) return { ...same, replayed: true };
    if (a.due_at && a.due_at < new Date()) throw new AppError(422, 'DEADLINE_PASSED', 'The deadline has passed');
    const { rows: [n] } = await db.query('SELECT count(*)::int AS n FROM attempts WHERE enrollment_id=$1', [e.id]);
    if (n.n >= a.max_attempts) throw new AppError(422, 'ATTEMPT_LIMIT', 'No attempts left');
    const { rows: [r] } = await db.query(
      'INSERT INTO attempts(enrollment_id,version_id,number,answers,score,passed,idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING number,score,passed',
      [e.id, v.id, n.n + 1, JSON.stringify(b.answers), score, score >= a.pass_mark, key]);
    await audit(db, req, 'attempt.submitted', a.id, { score });
    return { ...r, replayed: false, certified: await maybeCertify(db, e.id) };
  });
  res.status(result.replayed ? 200 : 201).json(result);
}));

work.post('/assignments/:id/submissions', role('learner'), h(async (req, res) => {
  const b = body(z.object({ content: z.string().trim().min(10).max(10000) }), req);
  const [a] = await q('SELECT * FROM assignments WHERE id=$1', [uuid(req.params.id)]);
  if (!a) throw notFound('Assignment');
  const e = await enrollmentFor(req.user, a.course_id);
  // A graded submission is final; an ungraded one may be replaced.
  const rows = await q(
    `INSERT INTO submissions(enrollment_id,assignment_id,content) VALUES ($1,$2,$3)
     ON CONFLICT (enrollment_id,assignment_id) DO UPDATE SET content=excluded.content, submitted_at=now() WHERE submissions.status='submitted' RETURNING id,status`,
    [e.id, a.id, b.content]);
  if (!rows.length) throw new AppError(409, 'ALREADY_GRADED', 'This assignment is already graded');
  res.status(201).json(rows[0]);
}));

const GRADABLE = `FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN courses c ON c.id=a.course_id
  JOIN enrollments e ON e.id=s.enrollment_id JOIN users u ON u.id=e.user_id
  WHERE c.org_id=$1 AND ($3='admin' OR c.owner_id=$2 OR EXISTS(SELECT 1 FROM course_assessors x WHERE x.course_id=c.id AND x.user_id=$2))`;

work.get('/grading', role('instructor', 'assessor', 'admin'), h(async (req, res) => {
  res.json(await q(`SELECT s.id,s.content,s.status,s.score,s.feedback,s.submitted_at,a.title AS assignment,c.title AS course,u.name AS learner ${GRADABLE} ORDER BY s.status DESC, s.submitted_at LIMIT 100`,
    [req.user.org_id, req.user.id, req.user.role]));
}));

work.post('/submissions/:id/grade', role('instructor', 'assessor', 'admin'), h(async (req, res) => {
  const b = body(z.object({ score: z.number().int().min(0).max(100), feedback: z.string().trim().max(2000).default('') }), req);
  const id = uuid(req.params.id);
  const [s] = await q(`SELECT s.id,s.enrollment_id,e.user_id,a.title ${GRADABLE} AND s.id=$4`, [req.user.org_id, req.user.id, req.user.role, id]);
  if (!s) throw notFound('Submission');
  await tx(async (db) => {
    await db.query(`UPDATE submissions SET status='graded', score=$2, feedback=$3 WHERE id=$1`, [id, b.score, b.feedback]);
    await db.query('INSERT INTO grade_history(submission_id,grader_id,score,feedback) VALUES ($1,$2,$3,$4)', [id, req.user.id, b.score, b.feedback]);
    await db.query('INSERT INTO notifications(user_id,message) VALUES ($1,$2)', [s.user_id, `"${s.title}" was graded: ${b.score}/100.`]);
    await audit(db, req, 'submission.graded', id, { score: b.score });
    await maybeCertify(db, s.enrollment_id);
  });
  res.json({ graded: true });
}));

work.put('/courses/:id/assessment', h(async (req, res) => {
  const c = await manageCourse(req.user, uuid(req.params.id));
  const b = body(z.object({ title: z.string().min(3).max(120), passMark: z.number().int().min(1).max(100), maxAttempts: z.number().int().min(1).max(20),
    questions: z.array(z.object({ text: z.string().min(3).max(500), options: z.array(z.string().min(1).max(200)).min(2).max(6), answer: z.number().int().min(0) })
      .refine((x) => x.answer < x.options.length, 'answer must point at an option')).min(1).max(50) }), req);
  const out = await tx(async (db) => {
    const { rows: [a] } = await db.query(`INSERT INTO assessments(course_id,title,pass_mark,max_attempts) VALUES ($1,$2,$3,$4)
      ON CONFLICT (course_id) DO UPDATE SET title=$2,pass_mark=$3,max_attempts=$4 RETURNING id`, [c.id, b.title, b.passMark, b.maxAttempts]);
    const { rows: [v] } = await db.query('INSERT INTO assessment_versions(assessment_id,version,questions) SELECT $1,coalesce(max(version),0)+1,$2 FROM assessment_versions WHERE assessment_id=$1 RETURNING version',
      [a.id, JSON.stringify(b.questions.map((x, i) => ({ id: `q${i + 1}`, ...x })))]);
    await audit(db, req, 'assessment.versioned', a.id, { version: v.version });
    return { id: a.id, version: v.version };
  });
  res.json(out);
}));

work.get('/certificates', h(async (req, res) => {
  res.json(await q(`SELECT x.code,x.issued_at,c.title,u.name FROM certificates x JOIN enrollments e ON e.id=x.enrollment_id JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.user_id
    WHERE e.user_id=$1 ORDER BY x.issued_at DESC`, [req.user.id]));
}));
work.get('/notifications', h(async (req, res) => {
  res.json(await q('SELECT id,message,read_at,created_at FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [req.user.id]));
}));
work.post('/notifications/read', h(async (req, res) => {
  await q('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [req.user.id]);
  res.status(204).end();
}));
