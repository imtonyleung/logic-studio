import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';

export interface User {
  id: string;
  email: string;
  username: string;
  password?: string;
  avatarUrl?: string;
  displayName?: string;
  role?: string;
  isActive?: boolean;
  emailVerified?: boolean;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
}

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  private client: Client;

  constructor() {
    const dbUrl = process.env.DATABASE_URL;
    this.client = new Client({ connectionString: dbUrl });
    this.client
      .connect()
      .then(() => this.logger.log('Database connected'))
      .catch((err) => this.logger.error('Database connection failed:', err.message));
  }

  async create(data: { email: string; username: string; password: string }): Promise<User> {
    const result = await this.client.query(
      `INSERT INTO users (id, email, username, password_hash, is_active, email_verified, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, TRUE, FALSE, NOW(), NOW())
       RETURNING id, email, username, is_active, email_verified, created_at, updated_at`,
      [data.email, data.username, data.password],
    );
    return result.rows[0];
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.client.query(
      'SELECT id, email, username, password_hash as password, avatar_url as "avatarUrl", display_name as "displayName", role, is_active as "isActive", email_verified as "emailVerified", created_at as "createdAt", updated_at as "updatedAt", last_login_at as "lastLoginAt" FROM users WHERE email = $1',
      [email],
    );
    return result.rows[0] || null;
  }

  async findById(id: string): Promise<User | null> {
    const result = await this.client.query(
      'SELECT id, email, username, avatar_url as "avatarUrl", display_name as "displayName", role, is_active as "isActive", email_verified as "emailVerified", created_at as "createdAt", updated_at as "updatedAt", last_login_at as "lastLoginAt" FROM users WHERE id = $1',
      [id],
    );
    return result.rows[0] || null;
  }

  async updateLastLogin(userId: string): Promise<void> {
    await this.client.query(
      'UPDATE users SET last_login_at = NOW() WHERE id = $1',
      [userId],
    );
  }
}
