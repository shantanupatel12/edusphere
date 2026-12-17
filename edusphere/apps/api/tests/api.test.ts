import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { seed } from '../src/seed.js';
import { pool, q } from '../src/lib/core.js';

const app = createApp();
const login = async (role: string) => (await request(app).post('/api/v1/auth/demo').send({ role })).body.accessToken as string;
const as = (t: string) => ({
  get: (u: string) => request(app).get(`/api/v1${u}`).auth(t, { type: 'bearer' }),
  post: (u: string) => request(app).post(`/api/v1${u}`).auth(t, { type: 'bearer' }),
});
let learner: string, teacher: string, admin: string, courseId: string, course: any;

beforeAll(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await seed();
  [learner, teacher, admin] = await Promise.all(['learner', 'instructor', 'admin'].map(login)) as [string, string, string];
  courseId = (await q("SELECT id FROM courses WHERE title LIKE 'Web%'"))[0].id;
  course = (await as(learner).get(`/courses/${courseId}`)).body;
});
afterAll(() => pool.end());

describe('authentication and roles', () => {
  it('rejects a missing token and a wrong password', async () => {
    expect((await request(app).get('/api/v1/courses')).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'learner@demo.test', password: 'nope' })).status).toBe(401);
  });
  it('validates input without leaking internals', async () => {
    const r = await request(app).post('/api/v1/auth/login').send({ email: 'x' });
    expect(r.status).toBe(400); expect(JSON.stringify(r.body)).not.toMatch(/at .*\.ts/);
  });
  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const first = await request(app).post('/api/v1/auth/demo').send({ role: 'learner' });
    const old = first.headers['set-cookie']![0]!.split(';')[0]!;
    const next = await request(app).post('/api/v1/auth/refresh').set('Cookie', old);
    expect(next.status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', old)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', next.headers['set-cookie']![0]!.split(';')[0]!)).status).toBe(401);
  });
  it('blocks a learner from staff endpoints', async () => {
    expect((await as(learner).get('/reports')).status).toBe(403);
    expect((await as(learner).get('/grading')).status).toBe(403);
    expect((await as(learner).post('/courses').send({ title: 'Hack', description: 'not allowed at all' })).status).toBe(403);
  });
});

describe('a learner cannot cheat through the API', () => {
  it('locked lessons return 403', async () => {
    const r = await as(learner).get(`/lessons/${course.progress.plan[2].id}`);
    expect(r.status).toBe(403); expect(r.body.error.code).toBe('LESSON_LOCKED');
    expect((await as(learner).post(`/lessons/${course.progress.plan[2].id}/complete`)).status).toBe(403);
  });
  it('assessment is closed until all lessons are done', async () => {
    expect((await as(learner).get(`/assessments/${course.assessment.id}`)).body.error.code).toBe('NOT_ELIGIBLE');
  });
  it('never sends the answer key, enforces the attempt limit under parallel requests, and replays duplicates', async () => {
    for (const l of course.progress.plan) expect((await as(learner).post(`/lessons/${l.id}/complete`)).status).toBe(200);
    const paper = (await as(learner).get(`/assessments/${course.assessment.id}`)).body;
    expect(JSON.stringify(paper)).not.toContain('"answer"');
    const send = (key: string) => as(learner).post(`/assessments/${paper.id}/attempts`).set('Idempotency-Key', key).send({ versionId: paper.versionId, answers: { q1: 0 } });
    const a = await send('same-key-0001'); const b = await send('same-key-0001');
    expect([a.status, b.status, b.body.replayed]).toEqual([201, 200, true]);
    const many = await Promise.all([1, 2, 3, 4, 5].map((n) => send(`parallel-key-${n}`)));
    expect(many.filter((r) => r.status === 201)).toHaveLength(2);
    expect((await q('SELECT count(*)::int AS n FROM attempts a JOIN enrollments e ON e.id=a.enrollment_id JOIN users u ON u.id=e.user_id WHERE u.email=$1', ['learner@demo.test']))[0].n).toBe(3);
  });
});

describe('grading and certificates', () => {
  it('issues one certificate only after every requirement is met', async () => {
    const sql = (await q("SELECT id FROM courses WHERE title LIKE 'SQL%'"))[0].id;
    expect((await as(learner).post(`/courses/${sql}/enroll`)).status).toBe(201);
    expect((await as(learner).post(`/courses/${sql}/enroll`)).status).toBe(200);
    let c = (await as(learner).get(`/courses/${sql}`)).body;
    for (const l of c.progress.plan) await as(learner).post(`/lessons/${l.id}/complete`);
    const paper = (await as(learner).get(`/assessments/${c.assessment.id}`)).body;
    const r = await as(learner).post(`/assessments/${paper.id}/attempts`).set('Idempotency-Key', 'sql-attempt-1').send({ versionId: paper.versionId, answers: { q1: 0, q2: 1 } });
    expect(r.body).toMatchObject({ score: 100, passed: true, certified: false });
    await as(learner).post(`/assignments/${c.assignments[0].id}/submissions`).send({ content: 'books, members and loans with keys' });
    const item = (await as(teacher).get('/grading')).body.find((s: any) => s.course.startsWith('SQL'));
    expect((await as(learner).post(`/submissions/${item.id}/grade`).send({ score: 100 })).status).toBe(403);
    expect((await as(teacher).post(`/submissions/${item.id}/grade`).send({ score: 101 })).status).toBe(400);
    expect((await as(teacher).post(`/submissions/${item.id}/grade`).send({ score: 80, feedback: 'Good' })).status).toBe(200);
    await as(teacher).post(`/submissions/${item.id}/grade`).send({ score: 85 });
    c = (await as(learner).get(`/courses/${sql}`)).body;
    expect(c.certificate.code).toMatch(/^EDU-/);
    expect((await as(learner).get('/certificates')).body).toHaveLength(1);
    await expect(q('UPDATE grade_history SET score=1')).rejects.toThrow(/append-only/);
  });
  it('gives admins a report with at-risk flags', async () => {
    const r = await as(admin).get('/reports');
    expect(r.body.learners.find((l: any) => l.name === 'Kabir Khan').flags.length).toBeGreaterThan(0);
  });
});

describe('study assistant', () => {
  it('cites only unlocked lessons of enrolled courses', async () => {
    const ok = await as(learner).post('/ai/ask').send({ question: 'What does a 404 status mean?' });
    expect(ok.body.sources[0].title).toBe('How HTTP works');
    expect(ok.body.answer).toContain('404 means not found');
    const no = await as(learner).post('/ai/ask').send({ question: 'Which library validates Pydantic request bodies?' });
    expect(no.body.sources.map((s: any) => s.title)).not.toContain('Request models');
  });
  it('can be switched off without breaking courses', async () => {
    process.env.AI_ENABLED = 'false';
    expect((await as(learner).post('/ai/ask').send({ question: 'hello there' })).status).toBe(503);
    expect((await as(learner).get('/courses')).status).toBe(200);
    delete process.env.AI_ENABLED;
  });
});
