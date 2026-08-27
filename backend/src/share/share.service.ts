import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

export interface ShareLink {
  id: string;
  document_id: string;
  share_key: string;
  access_level: 'view' | 'edit';
  expires_at?: Date;
  password_hash?: string;
  view_count: number;
  created_by: string;
  created_at: Date;
  is_active: boolean;
  /** Joined fields from DB queries (optional, only present in getShareLink results) */
  document_name?: string;
  owner_name?: string;
}

@Injectable()
export class ShareService {
  private readonly logger = new Logger(ShareService.name);
  private db: Client;

  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('Share service DB connection failed:', err.message),
      );
    }
  }

  /** 创建分享链接 */
  async createShareLink(
    documentId: string,
    ownerId: string,
    accessLevel: 'view' | 'edit' = 'view',
    expiresInDays?: number,
    password?: string,
  ): Promise<ShareLink> {
    const shareKey = randomBytes(16).toString('hex');

    // 计算过期时间
    let expiresAt: Date | null = null;
    if (expiresInDays) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresInDays);
    }

    const result = await this.db.query(
      `INSERT INTO share_links (id, document_id, share_key, access_level, expires_at, password_hash, view_count, created_by, created_at, is_active)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 0, $6, NOW(), TRUE)
       RETURNING *`,
      [
        documentId,
        shareKey,
        accessLevel,
        expiresAt,
        password ? this.hashPassword(password) : null,
        ownerId,
      ],
    );

    return result.rows[0];
  }

  /** 通过 share_key 获取分享信息 */
  async getShareLink(shareKey: string): Promise<ShareLink | null> {
    const result = await this.db.query(
      `SELECT sl.*, d.name as document_name, d.owner_id, u.username as owner_name
       FROM share_links sl
       JOIN documents d ON sl.document_id = d.id
       LEFT JOIN users u ON d.owner_id = u.id
       WHERE sl.share_key = $1 AND sl.is_active = TRUE`,
      [shareKey],
    );

    if (!result.rows.length) {
      return null;
    }

    const link = result.rows[0];

    // 检查是否过期
    if (link.expires_at && new Date() > link.expires_at) {
      return null;
    }

    return link;
  }

  /** 增加查看次数 */
  async incrementViewCount(shareKey: string): Promise<void> {
    await this.db.query(
      `UPDATE share_links SET view_count = view_count + 1 WHERE share_key = $1`,
      [shareKey],
    );
  }

  /** 禁用分享链接 */
  async disableShareLink(shareKey: string, userId: string): Promise<boolean> {
    // 验证是否是文档所有者
    const result = await this.db.query(
      `SELECT sl.id FROM share_links sl
       JOIN documents d ON sl.document_id = d.id
       WHERE sl.share_key = $1 AND d.owner_id = $2`,
      [shareKey, userId],
    );

    if (!result.rows.length) {
      return false;
    }

    await this.db.query(
      `UPDATE share_links SET is_active = FALSE WHERE share_key = $1`,
      [shareKey],
    );

    return true;
  }

  /** 获取用户的分享链接列表 */
  async getUserShareLinks(userId: string): Promise<ShareLink[]> {
    const result = await this.db.query(
      `SELECT sl.*, d.name as document_name
       FROM share_links sl
       JOIN documents d ON sl.document_id = d.id
       WHERE d.owner_id = $1
       ORDER BY sl.created_at DESC`,
      [userId],
    );
    return result.rows;
  }

  private hashPassword(password: string): string {
    return require('bcrypt').hashSync(password, 10);
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
