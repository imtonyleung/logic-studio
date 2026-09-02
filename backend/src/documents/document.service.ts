import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Client } from 'pg';
import { LockService } from '../lock/lock.service';

export type DocumentType =
  'flowchart' | 'structure' | 'sequence' | 'stateMachine' | 'freeform';
export type DocumentStatus = 'draft' | 'published' | 'archived';

export interface Document {
  id: string;
  title: string;
  description?: string;
  type: DocumentType;
  status: DocumentStatus;
  graphData: any;
  owner_id: string;
  createdAt: Date;
  updatedAt: Date;
  lock?: {
    locked: boolean;
    lockedBy?: string;
    lockedByUsername?: string;
    expiresAt?: string;
  };
}

@Injectable()
export class DocumentService {
  private readonly logger = new Logger(DocumentService.name);
  private client: Client;

  constructor(private readonly lockService: LockService) {
    this.client = new Client({ connectionString: process.env.DATABASE_URL });
    this.client.connect().catch(console.error);
  }

  async findAll(
    ownerId: string,
    page = 1,
    limit = 20,
    search?: string,
    type?: string,
  ): Promise<{ data: Document[]; total: number; page: number; totalPages: number }> {
    const offset = (page - 1) * limit;
    let whereClause = 'WHERE owner_id = $1 AND is_deleted = FALSE';
    const params: any[] = [ownerId];
    let paramIndex = 2;

    if (search) {
      whereClause += ` AND (name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (type) {
      whereClause += ` AND type = $${paramIndex}`;
      params.push(type);
      paramIndex++;
    }

    const result = await this.client.query(
      `SELECT id, name, description, type, status, created_at, updated_at
       FROM documents ${whereClause}
       ORDER BY updated_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset],
    );
    const countResult = await this.client.query(
      `SELECT COUNT(*) FROM documents ${whereClause}`,
      params,
    );
    const docs = result.rows.map(r => this.toDto(r)) as any[];
    // 并行加载所有文档的 graphData 和锁状态
    await Promise.all(docs.map(async (doc) => {
      doc.graphData = await this.getGraphData(doc.id);
      const lock = await this.lockService.getStatus(doc.id);
      if (lock) {
        doc.lock = {
          locked: true,
          lockedBy: lock.userId,
          lockedByUsername: lock.username,
          expiresAt: lock.expiresAt.toISOString(),
        };
      }
    }));
    return {
      data: docs,
      total: parseInt(countResult.rows[0].count, 10),
      page,
      totalPages: Math.ceil(parseInt(countResult.rows[0].count, 10) / limit),
    };
  }

  async findById(id: string): Promise<Document | null> {
    const result = await this.client.query(
      'SELECT * FROM documents WHERE id = $1 AND is_deleted = FALSE',
      [id],
    );
    if (!result.rows[0]) return null;
    const doc = this.toDto(result.rows[0]) as any;
    const lock = await this.lockService.getStatus(id);
    if (lock) {
      doc.lock = {
        locked: true,
        lockedBy: lock.userId,
        lockedByUsername: lock.username,
        expiresAt: lock.expiresAt.toISOString(),
      };
    }
    // 加载实际 graphData
    doc.graphData = await this.getGraphData(id);
    return doc;
  }

  async create(data: {
    title: string;
    description?: string;
    type?: DocumentType;
    owner_id: string;
    graphData?: any;
  }) {
    const result = await this.client.query(
      `INSERT INTO documents (id, owner_id, name, description, type, status, schema_version, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 'draft', '1.0', NOW(), NOW())
       RETURNING id, name as title, description, type, status, created_at as "createdAt", updated_at as "updatedAt"`,
      [data.owner_id, data.title, data.description || null, data.type || 'flowchart'],
    );
    const doc = result.rows[0];
    
    // 插入内容
    if (data.graphData) {
      await this.client.query(
        `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2::jsonb, LENGTH($2::text), md5($2::text), 1, NOW(), NOW())`,
        [doc.id, JSON.stringify(data.graphData)],
      );
    }
    
    return this.toDto(doc);
  }

  async update(
    id: string,
    data: Partial<{ title: string; description: string; type: DocumentType; status: DocumentStatus; graphData: any }>,
    actor?: { userId?: string; username?: string },
  ): Promise<Document> {
    const existing = await this.findById(id);
    if (!existing) throw new NotFoundException('Document not found');

    // 更新元数据
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;
    if (data.title !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(data.title);
    }
    if (data.description !== undefined) {
      fields.push(`description = $${idx++}`);
      values.push(data.description);
    }
    if (data.type !== undefined) {
      fields.push(`type = $${idx++}`);
      values.push(data.type);
    }
    if (data.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(data.status);
    }
    if (fields.length > 0) {
      fields.push(`updated_at = NOW()`);
      await this.client.query(
        `UPDATE documents SET ${fields.join(', ')} WHERE id = $${idx}`,
        [...values, id],
      );
    }

    // 更新内容：INSERT 新版本行（保留历史）；etag 去重，内容未变不新增版本
    if (data.graphData !== undefined) {
      const contentJson = JSON.stringify(data.graphData);
      const crypto = await import('crypto');
      const etag = crypto.createHash('md5').update(contentJson).digest('hex');
      const latest = await this.client.query(
        `SELECT version, etag FROM document_contents WHERE document_id = $1 ORDER BY version DESC LIMIT 1`,
        [id],
      );
      if (!latest.rows[0] || latest.rows[0].etag !== etag) {
        await this.client.query(
          `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at, changed_by, changed_by_username)
           VALUES (gen_random_uuid(), $1, $2::jsonb, LENGTH($2::text), $3,
                   (SELECT COALESCE(MAX(version), 0) + 1 FROM document_contents WHERE document_id = $1),
                   NOW(), NOW(), $4, $5)`,
          [id, contentJson, etag, actor?.userId ?? null, actor?.username ?? null],
        );
        const version = await this.client.query(
          `SELECT MAX(version) as v FROM document_contents WHERE document_id = $1`,
          [id],
        );
        await this.logAudit(id, actor?.userId, actor?.username, 'save', {
          version: version.rows[0]?.v ?? 1,
        });
      }
    }

    return this.findById(id) as Promise<Document>;
  }

  async remove(id: string): Promise<{ id: string }> {
    const result = await this.client.query(
      `UPDATE documents SET is_deleted = TRUE, deleted_at = NOW() WHERE id = $1 RETURNING id`,
      [id],
    );
    if (!result.rows[0]) throw new NotFoundException('Document not found');
    return { id: result.rows[0].id };
  }

  /** 获取文档版本历史（轻量列表，不含 content_json） */
  async getVersions(documentId: string, limit = 20): Promise<any[]> {
    const result = await this.client.query(
      `SELECT id, document_id, version, content_size, etag, label, tags, changed_by, changed_by_username, created_at, updated_at
       FROM document_contents
       WHERE document_id = $1
       ORDER BY version DESC
       LIMIT $2`,
      [documentId, limit],
    );
    return result.rows.map((r) => ({
      ...r,
      tags: r.tags ?? [],
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  }

  /** 获取单个版本的完整内容（Delta 对比 / 回滚预览用） */
  async getVersionDetail(documentId: string, version: number): Promise<any | null> {
    const result = await this.client.query(
      `SELECT id, document_id, content_json, content_size, etag, label, tags, changed_by, changed_by_username, version, created_at
       FROM document_contents
       WHERE document_id = $1 AND version = $2`,
      [documentId, version],
    );
    if (!result.rows[0]) return null;
    const row = result.rows[0];
    let content: any = null;
    try {
      content = JSON.parse(row.content_json);
    } catch {
      content = row.content_json;
    }
    return {
      id: row.id,
      documentId: row.document_id,
      version: row.version,
      contentSize: row.content_size,
      etag: row.etag,
      label: row.label,
      tags: row.tags ?? [],
      changedBy: row.changed_by,
      changedByUsername: row.changed_by_username,
      createdAt: row.created_at,
      content,
    };
  }

  /** 版本命名与标签（6.2.4） */
  async setVersionMeta(
    documentId: string,
    version: number,
    meta: { label?: string | null; tags?: string[] },
    actor?: { userId?: string; username?: string },
  ): Promise<any> {
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;
    if (meta.label !== undefined) {
      fields.push(`label = $${idx++}`);
      values.push(meta.label);
    }
    if (meta.tags !== undefined) {
      fields.push(`tags = $${idx++}`);
      values.push(meta.tags);
    }
    if (fields.length === 0) throw new NotFoundException('No meta to update');

    const result = await this.client.query(
      `UPDATE document_contents SET ${fields.join(', ')} WHERE document_id = $${idx} AND version = $${idx + 1} RETURNING version, label, tags`,
      [...values, documentId, version],
    );
    if (!result.rows[0]) throw new NotFoundException('Version not found');

    await this.logAudit(documentId, actor?.userId, actor?.username, 'version-meta', {
      version,
      label: meta.label,
      tags: meta.tags,
    });
    return result.rows[0];
  }

  /** 回滚到指定版本：以目标内容新建最新版本（保留历史、可再撤销） */
  async rollbackToVersion(
    documentId: string,
    targetVersion: number,
    actor?: { userId?: string; username?: string },
  ): Promise<Document> {
    const result = await this.client.query(
      `SELECT content_json FROM document_contents
       WHERE document_id = $1 AND version = $2`,
      [documentId, targetVersion],
    );
    if (!result.rows.length) {
      throw new NotFoundException('Version not found');
    }

    const content = result.rows[0].content_json;
    await this.client.query(
      `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at, changed_by, changed_by_username)
       VALUES (gen_random_uuid(), $1, $2::jsonb, LENGTH($2::text), md5($2::text), (SELECT MAX(version) FROM document_contents WHERE document_id = $1) + 1, NOW(), NOW(), $3, $4)`,
      [documentId, content, actor?.userId ?? null, actor?.username ?? null],
    );
    await this.logAudit(documentId, actor?.userId, actor?.username, 'rollback', {
      fromVersion: targetVersion,
      toVersion: (await this.client.query(
        `SELECT MAX(version) as v FROM document_contents WHERE document_id = $1`,
        [documentId],
      )).rows[0]?.v ?? targetVersion + 1,
    });

    return this.findById(documentId) as Promise<Document>;
  }

  /** 记录操作审计日志（6.2.5） */
  async logAudit(
    documentId: string,
    userId?: string,
    username?: string,
    action: string = 'unknown',
    detail: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      await this.client.query(
        `INSERT INTO audit_logs (document_id, user_id, username, action, detail)
         VALUES ($1, $2, $3, $4, $5)`,
        [documentId, userId ?? null, username ?? null, action, JSON.stringify(detail)],
      );
    } catch (e) {
      this.logger.warn(`logAudit failed (${action}): ${(e as Error).message}`);
    }
  }

  /** 查询文档操作审计日志 */
  async getAuditLogs(documentId: string, limit = 100): Promise<any[]> {
    const result = await this.client.query(
      `SELECT id, user_id, username, action, detail, created_at
       FROM audit_logs
       WHERE document_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [documentId, limit],
    );
    return result.rows.map((r) => ({
      ...r,
      detail: typeof r.detail === 'string' ? JSON.parse(r.detail) : r.detail,
    }));
  }

  /** 从 document_contents 获取文档最新版本的 graphData */
  private async getGraphData(documentId: string): Promise<any> {
    const result = await this.client.query(
      `SELECT content_json FROM document_contents
       WHERE document_id = $1
       ORDER BY version DESC LIMIT 1`,
      [documentId],
    );
    if (result.rows[0]?.content_json) {
      return result.rows[0].content_json;
    }
    return {};
  }

  private toDto(row: any): Document {
    return {
      id: row.id,
      title: row.name,
      description: row.description,
      type: row.type,
      status: row.status,
      graphData: {} as any, // placeholder, will be set async
      owner_id: row.owner_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
