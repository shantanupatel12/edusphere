// Synthetic demo data. Safe to run repeatedly.
import { pool, q, tx } from './lib/core.js';
import { hashPassword } from './lib/auth.js';
import { maybeCertify } from './lib/learning.js';
import { migrate } from './migrate.js';
import { DEMO_EMAILS } from './routes/auth.js';

type L = [string, string, string];
const COURSES: { title: string; level: string; description: string; lessons: L[]; quiz: [string, string[], number][]; assignment: [string, string] }[] = [
  { title: 'Web Development Foundations', level: 'Beginner', description: 'How the web works, from HTTP requests to accessible pages.',
    lessons: [
      ['Basics', 'How HTTP works', 'HTTP is a request and response protocol. A browser sends a request with a method such as GET or POST. The server replies with a status code, headers and a body. A status of 200 means success and 404 means not found.'],
      ['Basics', 'Semantic HTML', 'Semantic HTML uses elements that describe meaning, such as header, nav, main and button. Screen readers rely on these elements. A real button works with the keyboard without extra code.'],
      ['Styling', 'Responsive layouts with CSS', 'Responsive design adapts a page to the screen width. Flexbox arranges items in one direction and grid arranges rows and columns. Media queries change styles at chosen widths.'],
    ],
    quiz: [['Which status code means not found?', ['200', '301', '404', '500'], 2], ['Which element is best for an action?', ['div', 'button', 'span'], 1], ['Which CSS feature lays out rows and columns together?', ['Grid', 'Float', 'Z-index'], 0]],
    assignment: ['Build a profile page', 'Describe how you would build an accessible, responsive profile page. Paste your HTML outline.'] },
  { title: 'SQL and PostgreSQL Essentials', level: 'Intermediate', description: 'Tables, keys, transactions and indexes for real applications.',
    lessons: [
      ['Modelling', 'Tables and keys', 'A primary key identifies each row. A foreign key links one table to another and keeps references valid. Unique constraints stop duplicate records.'],
      ['Modelling', 'Transactions', 'A transaction groups statements so that all succeed or none do. Row locks with SELECT FOR UPDATE stop two requests from changing the same data at once.'],
      ['Performance', 'Indexes', 'An index speeds up lookups on a column but adds cost to writes. Measure slow queries with EXPLAIN ANALYZE before adding an index.'],
    ],
    quiz: [['What identifies each row?', ['Primary key', 'View', 'Trigger'], 0], ['What makes statements succeed or fail together?', ['Index', 'Transaction', 'Schema'], 1]],
    assignment: ['Design a library schema', 'List the tables, keys and constraints for a small library system.'] },
  { title: 'Python APIs with FastAPI', level: 'Intermediate', description: 'Typed request validation and testing with Pydantic and pytest.',
    lessons: [
      ['API', 'Request models', 'FastAPI validates request bodies with Pydantic models. Invalid input is rejected with status 422 before your code runs.'],
      ['API', 'Testing endpoints', 'The TestClient calls your application without a running server. Write tests for success, invalid input and missing authorization.'],
    ],
    quiz: [['Which library validates request bodies?', ['Pydantic', 'NumPy', 'Jinja'], 0]],
    assignment: ['Describe an endpoint', 'Design one endpoint with its input model and error cases.'] },
];

export async function seed() {
  await migrate();
  if ((await q('SELECT 1 FROM users LIMIT 1')).length) return console.log('Already seeded');
  const password = hashPassword(process.env.SEED_DEMO_PASSWORD || 'EduDemo#2026');
  await tx(async (db) => {
    const one = async (sql: string, p: unknown[]) => (await db.query(sql, p)).rows[0];
    const org = await one('SELECT id FROM organizations ORDER BY name LIMIT 1', []);
    const user = async (email: string, name: string, role: string) =>
      (await one('INSERT INTO users(org_id,email,name,role,password_hash) VALUES ($1,$2,$3,$4,$5) RETURNING id', [org.id, email, name, role, password])).id as string;
    const learner = await user(DEMO_EMAILS.learner, 'Aarav Sharma', 'learner');
    const teacher = await user(DEMO_EMAILS.instructor, 'Priya Nair', 'instructor');
    await user(DEMO_EMAILS.author, 'Rohan Das', 'author');
    const assessor = await user(DEMO_EMAILS.assessor, 'Meera Iyer', 'assessor');
    await user(DEMO_EMAILS.admin, 'Admin User', 'admin');
    const others = [await user('neha@demo.test', 'Neha Gupta', 'learner'), await user('kabir@demo.test', 'Kabir Khan', 'learner')];
    for (const [i, c] of COURSES.entries()) {
      const course = await one('INSERT INTO courses(org_id,owner_id,title,description,level,published) VALUES ($1,$2,$3,$4,$5,true) RETURNING id', [org.id, teacher, c.title, c.description, c.level]);
      await db.query('INSERT INTO course_assessors VALUES ($1,$2)', [course.id, assessor]);
      const topics = [...new Set(c.lessons.map((l) => l[0]))];
      const lessonIds: string[] = [];
      for (const [ti, name] of topics.entries()) {
        const t = await one('INSERT INTO topics(course_id,title,position) VALUES ($1,$2,$3) RETURNING id', [course.id, name, ti + 1]);
        for (const [li, l] of c.lessons.filter((x) => x[0] === name).entries())
          lessonIds.push((await one('INSERT INTO lessons(topic_id,title,content,position) VALUES ($1,$2,$3,$4) RETURNING id', [t.id, l[1], l[2], li + 1])).id);
      }
      const a = await one('INSERT INTO assessments(course_id,title,pass_mark,max_attempts) VALUES ($1,$2,60,3) RETURNING id', [course.id, `${c.title} quiz`]);
      const v = await one('INSERT INTO assessment_versions(assessment_id,version,questions) VALUES ($1,1,$2) RETURNING id',
        [a.id, JSON.stringify(c.quiz.map(([text, options, answer], n) => ({ id: `q${n + 1}`, text, options, answer })))]);
      const as = await one('INSERT INTO assignments(course_id,title,instructions) VALUES ($1,$2,$3) RETURNING id', [course.id, ...c.assignment]);
      if (i === 0) {
        // Demo learner is part way through; another learner has finished; a third is stuck.
        const enroll = async (uid: string) => (await one(`INSERT INTO enrollments(user_id,course_id,created_at) VALUES ($1,$2, now() - interval '10 days') RETURNING id`, [uid, course.id])).id as string;
        const mine = await enroll(learner);
        await db.query('INSERT INTO lesson_progress(enrollment_id,lesson_id) VALUES ($1,$2)', [mine, lessonIds[0]]);
        const done = await enroll(others[0]!);
        for (const id of lessonIds) await db.query('INSERT INTO lesson_progress(enrollment_id,lesson_id) VALUES ($1,$2)', [done, id]);
        await db.query(`INSERT INTO attempts(enrollment_id,version_id,number,answers,score,passed,idempotency_key) VALUES ($1,$2,1,'{}',100,true,'seed-attempt-1')`, [done, v.id]);
        await db.query(`INSERT INTO submissions(enrollment_id,assignment_id,content,status,score,feedback) VALUES ($1,$2,'A semantic outline with header, main and footer.','graded',88,'Clear structure.')`, [done, as.id]);
        await maybeCertify(db, done);
        const stuck = await enroll(others[1]!);
        await db.query(`INSERT INTO submissions(enrollment_id,assignment_id,content) VALUES ($1,$2,'I would use a header, a photo and a short list of skills with flexbox.')`, [stuck, as.id]);
      }
    }
  });
  console.log('Demo data created');
}
if (process.argv[1]?.endsWith('seed.ts')) { await seed(); await pool.end(); }
