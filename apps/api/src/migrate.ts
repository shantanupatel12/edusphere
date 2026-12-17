import fs from 'node:fs';
import { pool, tx } from './lib/core.js';

export async function migrate() {
  await tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(42)');
    const { rows } = await db.query("SELECT to_regclass('public.users') AS t");
    if (!rows[0].t) await db.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
    await db.query("INSERT INTO organizations(name) SELECT 'EduSphere Academy' WHERE NOT EXISTS (SELECT 1 FROM organizations)");
  });
}
if (process.argv[1]?.endsWith('migrate.ts')) { await migrate(); console.log('Schema ready'); await pool.end(); }
