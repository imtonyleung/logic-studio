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
    for (const doc of docs) {
      const lock = await this.lockService.getStatus(doc.id);
      if (lock) {
        doc.lock = {
          locked: true,
          lockedBy: lock.userId,
          lockedByUsername: lock.username,
          expiresAt: lock.expiresAt.toISOString(),
        };
      }
    }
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
         VALUES (gen_random_uuid(), $1, $2, LENGTH($2), md5($2), 1, NOW(), NOW())`,
        [doc.id, JSON.stringify(data.graphData)],
      );
    }
    
    return this.toDto(doc);
  }

  async update(
    id: string,
    data: Partial<{ title: string; description: string; type: DocumentType; status: DocumentStatus; graphData: any }>,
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

    // 更新内容
    if (data.graphData !== undefined) {
      const contentJson = JSON.stringify(data.graphData);
      await this.client.query(
        `UPDATE document_contents 
         SET content_json = $1, content_size = LENGTH($1), etag = md5($1), version = version + 1, updated_at = NOW()
         WHERE document_id = $2`,
        [contentJson, id],
      );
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

  /** 获取文档版本历史 */
  async getVersions(documentId: string, limit = 20): Promise<any[]> {
    const result = await this.client.query(
      `SELECT id, document_id, content_json, version, content_size, etag, created_at, updated_at
       FROM document_contents
       WHERE document_id = $1
       ORDER BY version DESC
       LIMIT $2`,
      [documentId, limit],
    );
    return result.rows;
  }

  /** 回滚到指定版本 */
  async rollbackToVersion(documentId: string, targetVersion: number): Promise<Document> {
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
      `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, LENGTH($2), md5($2), (SELECT MAX(version) FROM document_contents WHERE document_id = $1) + 1, NOW(), NOW())`,
      [documentId, content],
    );

    return this.findById(documentId) as Promise<Document>;
  }

  private toDto(row: any): Document {
    return {
      id: row.id,
      title: row.name,
      description: row.description,
      type: row.type,
      status: row.status,
      graphData: {},
      owner_id: row.owner_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
