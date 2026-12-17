// Business rules for progress, unlocking and certificates. The browser is never trusted for any of these.
import crypto from 'node:crypto';
import { q, forbidden, notFound, type Db } from './core.js';
import type { User } from './auth.js';

export async function courseFor(user: User, courseId: string) {
  const [c] = await q('SELECT * FROM courses WHERE id=$1 AND org_id=$2', [courseId, user.org_id]);
  if (!c) throw notFound('Course');
  return c;
}
export const canManage = (user: User, course: { owner_id: string }) =>
  user.role === 'admin' || (['instructor', 'author'].includes(user.role) && course.owner_id === user.id);

export async function manageCourse(user: User, courseId: string) {
  const c = await courseFor(user, courseId);
  if (!canManage(user, c)) throw forbidden('Only the course owner or an admin can change this course');
  return c;
}
export async function enrollmentFor(user: User, courseId: string) {
  await courseFor(user, courseId);
  const [e] = await q('SELECT * FROM enrollments WHERE user_id=$1 AND course_id=$2', [user.id, courseId]);
  if (!e) throw forbidden('Enroll in this course first', 'NOT_ENROLLED');
  return e as { id: string; course_id: string; user_id: string };
}
/** Lessons in order. A lesson is unlocked only when every earlier lesson is complete. */
export async function lessonPlan(enrollmentId: string, courseId: string) {
  const rows = await q<{ id: string; title: string; topic: string; minutes: number; done: boolean }>(
    `SELECT l.id, l.title, t.title AS topic, l.minutes, p.lesson_id IS NOT NULL AS done
       FROM lessons l JOIN topics t ON t.id=l.topic_id
       LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.enrollment_id=$1
      WHERE t.course_id=$2 ORDER BY t.position, l.position`, [enrollmentId, courseId]);
  let open = true;
  return rows.map((l) => { const unlocked = open || l.done; open = open && l.done; return { ...l, unlocked }; });
}
export async function progressOf(enrollmentId: string, courseId: string) {
  const plan = await lessonPlan(enrollmentId, courseId);
  const done = plan.filter((l) => l.done).length;
  return { plan, done, total: plan.length, percent: plan.length ? Math.round((done * 100) / plan.length) : 0 };
}
/** Issues the certificate only when every requirement is met. Safe to call repeatedly. */
export async function maybeCertify(db: Db, enrollmentId: string) {
  const { rows: [r] } = await db.query(
    `SELECT e.user_id, c.title,
       (SELECT count(*) FROM lessons l JOIN topics t ON t.id=l.topic_id WHERE t.course_id=e.course_id) AS lessons,
       (SELECT count(*) FROM lesson_progress p WHERE p.enrollment_id=e.id) AS done,
       NOT EXISTS (SELECT 1 FROM assessments a WHERE a.course_id=e.course_id AND NOT EXISTS (
          SELECT 1 FROM attempts x JOIN assessment_versions v ON v.id=x.version_id WHERE x.enrollment_id=e.id AND v.assessment_id=a.id AND x.passed)) AS assessed,
       NOT EXISTS (SELECT 1 FROM assignments a WHERE a.course_id=e.course_id AND NOT EXISTS (
          SELECT 1 FROM submissions s WHERE s.enrollment_id=e.id AND s.assignment_id=a.id AND s.status='graded' AND s.score >= a.pass_score)) AS assigned
     FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.id=$1`, [enrollmentId]);
  if (!r || Number(r.lessons) === 0 || Number(r.done) < Number(r.lessons) || !r.assessed || !r.assigned) return false;
  const ins = await db.query('INSERT INTO certificates(enrollment_id,code) VALUES ($1,$2) ON CONFLICT (enrollment_id) DO NOTHING',
    [enrollmentId, `EDU-${crypto.randomBytes(6).toString('hex').toUpperCase()}`]);
  if (ins.rowCount) await db.query('INSERT INTO notifications(user_id,message) VALUES ($1,$2)', [r.user_id, `Your certificate for "${r.title}" is ready.`]);
  return Boolean(ins.rowCount);
}
