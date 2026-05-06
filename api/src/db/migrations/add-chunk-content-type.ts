import { sql } from 'drizzle-orm';
import { db } from '../index';

export async function up() {
  await db.execute(sql`
    ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'text';
  `);

  await db.execute(sql`
    ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS page_number integer;
  `);
}

export async function down() {
  await db.execute(sql`ALTER TABLE chunks DROP COLUMN IF EXISTS content_type;`);
  await db.execute(sql`ALTER TABLE chunks DROP COLUMN IF EXISTS page_number;`);
}
