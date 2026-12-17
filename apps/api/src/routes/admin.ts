import { Router } from 'express';
import { q, h } from '../lib/core.js';
import { role } from '../lib/auth.js';
import { atRisk } from '../lib/python.js';

export const admin = Router();
admin.get('/reports', role('admin', 'instructor'), h(async (req, res) => {
  const scope = [req.user.org_id, req.user.role === 'admin' ? null : req.user.id];
  const where = 'c.org_id=$1 AND ($2::uuid IS NULL OR c.owner_id=$2)';
  const courses = await q(
    `SELECT c.id,c.title,count(e.id)::int AS enrolled,count(x.id)::int AS completed
       FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id LEFT JOIN certificates x ON x.enrollment_id=e.id
      WHERE ${where} GROUP BY c.id ORDER BY enrolled DESC, c.title`, scope);
  const learners = await q(
    `SELECT e.id, u.name, c.title AS course,
       coalesce(round(100.0*(SELECT count(*) FROM lesson_progress p WHERE p.enrollment_id=e.id) /
         nullif((SELECT count(*) FROM lessons l JOIN topics t ON t.id=l.topic_id WHERE t.course_id=c.id),0)),0)::int AS percent,
       (SELECT count(*)::int FROM attempts a WHERE a.enrollment_id=e.id AND NOT a.passed) AS failed_attempts,
       extract(day FROM now() - greatest(e.created_at,
         (SELECT max(completed_at) FROM lesson_progress p WHERE p.enrollment_id=e.id),
         (SELECT max(created_at) FROM attempts a WHERE a.enrollment_id=e.id)))::int AS days_inactive
     FROM enrollments e JOIN users u ON u.id=e.user_id JOIN courses c ON c.id=e.course_id WHERE ${where} ORDER BY u.name LIMIT 200`, scope);
  const flags = await atRisk(learners as any);
  res.json({ courses, learners: learners.map((l) => ({ ...l, flags: flags[l.id] ?? [] })) });
}));
admin.get('/audit', role('admin'), h(async (req, res) => {
  res.json(await q(`SELECT a.id,a.action,a.at,u.name FROM audit_log a JOIN users u ON u.id=a.actor_id WHERE u.org_id=$1 ORDER BY a.id DESC LIMIT 30`, [req.user.org_id]));
}));
