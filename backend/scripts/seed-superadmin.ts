import { Client } from 'pg';
import * as bcrypt from 'bcryptjs';

async function createSuperAdmin() {
  const dbUrl = process.env.DATABASE_URL || 'postgresql://logicstudio:logicstudio123@localhost:5432/logicstudio';
  const client = new Client({ connectionString: dbUrl });
  
  await client.connect();
  console.log('Connected to database');

  const email = 'superadmin@logicstudio.local';
  const username = 'superadmin';
  const password = 'P@55word';
  const passwordHash = await bcrypt.hash(password, 10);
  const id = 'user_superadmin_000001';

  try {
    await client.query(`
      INSERT INTO "users" (id, email, username, password_hash, is_active, email_verified, display_name)
      VALUES ($1, $2, $3, $4, true, true, '超级管理员')
      ON CONFLICT (email) DO NOTHING
    `, [id, email, username, passwordHash]);
    console.log(`✅ Super admin user created: ${username} / ${email}`);
  } catch (err) {
    // Check if table uses different column names (password instead of password_hash)
    try {
      await client.query(`
        INSERT INTO "User" (id, email, username, password)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (email) DO NOTHING
      `, [id, email, username, passwordHash]);
      console.log(`✅ Super admin user created in "User" table: ${username}`);
    } catch (err2) {
      console.error('Failed to insert into "User" table:', err2.message);
    }
  }

  // Verify
  const result = await client.query('SELECT id, email, username, is_active, email_verified FROM "users" WHERE username = $1', [username]);
  if (result.rows.length > 0) {
    console.log('Verified:', result.rows[0]);
  } else {
    console.log('⚠️ User not found in "users" table, checking alternative...');
    const alt = await client.query('SELECT id, email, username FROM "User" WHERE username = $1', [username]);
    if (alt.rows.length > 0) console.log('Verified in User table:', alt.rows[0]);
  }

  await client.end();
}

createSuperAdmin().catch(console.error);
