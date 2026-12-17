import { Router } from 'express';
import { z } from 'zod';
import { q, h, body, uuid, tx, pool, audit, AppError, notFound, forbidden } from '../lib/core.js';
import { role } from '../lib/auth.js';
import { courseFor, manageCourse, canManage, enrollmentFor, progressOf, maybeCertify } from '../lib/learning.js';

export const courses = Router();

courses.get('/', h(async (req, res) => {
  const p = z.object({ search: z.string().max(80).default(''), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(12) }).parse(req.query);
  const rows = await q(
    `SELECT c.id,c.title,c.description,c.level,c.published,c.owner_id,u.name AS instructor,
       (SELECT count(*)::int FROM lessons l JOIN topics t ON t.id=l.topic_id WHERE t.course_id=c.id) AS lessons,
       EXISTS(SELECT 1 FROM enrollments e WHERE e.course_id=c.id AND e.user_id=$2) AS enrolled, count(*) OVER()::int AS total
     FROM courses c JOIN users u ON u.id=c.owner_id
     WHERE c.org_id=$1 AND (c.published OR c.owner_id=$2 OR $3='admin') AND c.title ILIKE $4
     ORDER BY c.created_at, c.title LIMIT $5 OFFSET $6`,
    [req.user.org_id, req.user.id, req.user.role, `%${p.search.replace(/[\\%_]/g, '\\$&')}%`, p.limit, (p.page - 1) * p.limit]);
  res.json({ items: rows.map(({ total, ...r }) => ({ ...r, canManage: canManage(req.user, r as any) })), total: rows[0]?.total ?? 0, page: p.page });
}));

courses.post('/', role('instructor', 'author', 'admin'), h(async (req, res) => {
  const b = body(z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(10).max(2000), level: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Beginner') }), req);
  const [c] = await q('INSERT INTO courses(org_id,owner_id,title,description,level) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.org_id, req.user.id, b.title, b.description, b.level]);
  await audit(pool, req, 'course.created', c!.id);
  res.status(201).json(c);
}));

courses.get('/:id', h(async (req, res) => {
  const c = await courseFor(req.user, uuid(req.params.id));
  const manage = canManage(req.user, c);
  if (!c.published && !manage) throw notFound('Course');
  const [e] = await q('SELECT id FROM enrollments WHERE user_id=$1 AND course_id=$2', [req.user.id, c.id]);
  const progress = await progressOf(e?.id ?? '00000000-0000-0000-0000-000000000000', c.id);
  if (!e) progress.plan = progress.plan.map((l) => ({ ...l, unlocked: false }));
  const [a] = await q(
    `SELECT a.id,a.title,a.pass_mark,a.max_attempts,a.due_at,
       (SELECT count(*)::int FROM attempts x WHERE x.enrollment_id=$2) AS used,
       (SELECT max(score) FROM attempts x WHERE x.enrollment_id=$2) AS best,
       coalesce((SELECT bool_or(passed) FROM attempts x WHERE x.enrollment_id=$2), false) AS passed
     FROM assessments a WHERE a.course_id=$1`, [c.id, e?.id ?? null]);
  const assignments = await q(
    `SELECT a.id,a.title,a.instructions,a.pass_score,s.status,s.score,s.feedback,s.content
       FROM assignments a LEFT JOIN submissions s ON s.assignment_id=a.id AND s.enrollment_id=$2 WHERE a.course_id=$1 ORDER BY a.title`, [c.id, e?.id ?? null]);
  const [cert] = e ? await q('SELECT code,issued_at FROM certificates WHERE enrollment_id=$1', [e.id]) : [];
  res.json({ ...c, canManage: manage, enrolled: Boolean(e), progress, assessment: a ?? null, assignments, certificate: cert ?? null });
}));

courses.post('/:id/enroll', role('learner'), h(async (req, res) => {
  const c = await courseFor(req.user, uuid(req.params.id));
  if (!c.published) throw notFound('Course');
  const ins = await q('INSERT INTO enrollments(user_id,course_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id', [req.user.id, c.id]);
  if (ins.length) await q('INSERT INTO notifications(user_id,message) VALUES ($1,$2)', [req.user.id, `You are enrolled in "${c.title}".`]);
  res.status(ins.length ? 201 : 200).json({ enrolled: true });
}));

courses.post('/:id/publish', h(async (req, res) => {
  const c = await manageCourse(req.user, uuid(req.params.id));
  const [n] = await q('SELECT count(*)::int AS n FROM lessons l JOIN topics t ON t.id=l.topic_id WHERE t.course_id=$1', [c.id]);
  if (!n!.n) throw new AppError(422, 'NO_LESSONS', 'Add at least one lesson before publishing');
  await q('UPDATE courses SET published=true, version=version+1 WHERE id=$1', [c.id]);
  res.json({ published: true });
}));

courses.post('/:id/lessons', h(async (req, res) => {
  const c = await manageCourse(req.user, uuid(req.params.id));
  const b = body(z.object({ topic: z.string().trim().min(2).max(100), title: z.string().trim().min(2).max(120), content: z.string().trim().min(10).max(20000),
    videoUrl: z.url({ protocol: /^https$/ }).optional(), minutes: z.number().int().min(1).max(600).default(5) }), req);
  const lesson = await tx(async (db) => {
    await db.query('SELECT 1 FROM courses WHERE id=$1 FOR UPDATE', [c.id]); // serialises position numbers
    let { rows: [t] } = await db.query('SELECT id FROM topics WHERE course_id=$1 AND title=$2', [c.id, b.topic]);
    if (!t) ({ rows: [t] } = await db.query('INSERT INTO topics(course_id,title,position) SELECT $1,$2,coalesce(max(position),0)+1 FROM topics WHERE course_id=$1 RETURNING id', [c.id, b.topic]));
    const { rows: [l] } = await db.query(
      'INSERT INTO lessons(topic_id,title,content,video_url,minutes,position) SELECT $1,$2,$3,$4,$5,coalesce(max(position),0)+1 FROM lessons WHERE topic_id=$1 RETURNING id,title',
      [t.id, b.title, b.content, b.videoUrl ?? null, b.minutes]);
    await audit(db, req, 'lesson.created', l.id, { course: c.id });
    return l;
  });
  res.status(201).json(lesson);
}));

export const lessons = Router();
/** A locked lesson's content is never sent to a learner, whatever the browser asks for. */
async function openLesson(req: any) {
  const id = uuid(req.params.id);
  const [l] = await q('SELECT l.*, t.course_id FROM lessons l JOIN topics t ON t.id=l.topic_id WHERE l.id=$1', [id]);
  if (!l) throw notFound('Lesson');
  const c = await courseFor(req.user, l.course_id);
  if (canManage(req.user, c)) return { lesson: l, enrollment: null };
  const e = await enrollmentFor(req.user, l.course_id);
  const { plan } = await progressOf(e.id, l.course_id);
  if (!plan.find((x) => x.id === id)?.unlocked) throw forbidden('Finish the earlier lessons first', 'LESSON_LOCKED');
  return { lesson: l, enrollment: e };
}
lessons.get('/:id', h(async (req, res) => { res.json((await openLesson(req)).lesson); }));
lessons.post('/:id/complete', role('learner'), h(async (req, res) => {
  const { lesson, enrollment } = await openLesson(req);
  const certified = await tx(async (db) => {
    await db.query('INSERT INTO lesson_progress(enrollment_id,lesson_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [enrollment!.id, lesson.id]);
    return maybeCertify(db, enrollment!.id);
  });
  res.json({ completed: true, certified });
}));
