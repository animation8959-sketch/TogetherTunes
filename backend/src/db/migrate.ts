import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { config } from '../config.js';

async function migrate() {
  const t0 = Date.now();
  if (!config.databaseUrl) {
    console.log('No DATABASE_URL configured — TogetherTunes is running in local JSON store mode.');
    console.log('Set DATABASE_URL to run PostgreSQL schema migrations.');
    return;
  }

  const schemaPath = path.resolve(process.cwd(), 'src/db/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  const pool = new Pool({ connectionString: config.databaseUrl });
  try {
    await pool.query(sql);
    console.log(`PostgreSQL schema migration complete in ${Date.now() - t0}ms`);
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err?.message || err);
  process.exit(1);
});
