import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Client } from 'pg';

export interface Template {
  id: string;
  name: string;
  description?: string;
  type: string;
  graphData: any;
  thumbnail?: string;
  tags?: string[];
  owner_id?: string;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class TemplateService {
  private readonly logger = new Logger(TemplateService.name);
  private db: Client;

  constructor() {
    const dbUrl = process.env.DATABASE_URL;
    this.db = new Client({ connectionString: dbUrl });
    this.db.connect().catch((err) =>
      this.logger.error('Template service DB connection failed:', err.message),
    );
  }

  async findAll(): Promise<Template[]> {
    const result = await this.db.query(
      `SELECT id, name, description, type, graph_data as "graphData", 
              owner_id, created_at as "createdAt", updated_at as "updatedAt"
       FROM templates
       WHERE is_system = TRUE
       ORDER BY name`,
    );
    return result.rows.map(row => ({
      ...row,
      graphData: row.graphData || {},
      tags: [],
    }));
  }

  async findUserTemplates(userId: string): Promise<Template[]> {
    const result = await this.db.query(
      `SELECT id, name, description, type, graph_data as "graphData", 
              owner_id, created_at as "createdAt", updated_at as "updatedAt"
       FROM templates
       WHERE owner_id = $1
       ORDER BY updated_at DESC`,
      [userId],
    );
    return result.rows.map(row => ({
      ...row,
      graphData: row.graphData || {},
      tags: [],
    }));
  }

  async findById(id: string): Promise<Template | null> {
    const result = await this.db.query(
      `SELECT id, name, description, type, graph_data as "graphData", 
              owner_id, created_at as "createdAt", updated_at as "updatedAt"
       FROM templates
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? { ...row, graphData: row.graphData || {}, tags: [] } : null;
  }

  async create(data: {
    owner_id: string;
    name: string;
    description?: string;
    type: string;
    graphData: any;
    thumbnail?: string;
    tags?: string[];
  }): Promise<Template> {
    const now = new Date();
    const result = await this.db.query(
      `INSERT INTO templates (id, name, description, type, graph_data, owner_id, is_system, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, FALSE, $6, $7)
       RETURNING id, name, description, type, graph_data as "graphData", 
                 owner_id, created_at as "createdAt", updated_at as "updatedAt"`,
      [
        data.name,
        data.description,
        data.type,
        JSON.stringify(data.graphData || {}),
        data.owner_id,
        now,
        now,
      ],
    );
    return { ...result.rows[0], graphData: data.graphData || {}, tags: data.tags || [] };
  }

  async update(id: string, data: Partial<{ name: string; description: string; type: string; graphData: any; thumbnail: string; tags: string[] }>): Promise<Template> {
    const existing = await this.findById(id);
    if (!existing) throw new NotFoundException('Template not found');

    const now = new Date();
    const result = await this.db.query(
      `UPDATE templates
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           type = COALESCE($3, type),
           graph_data = COALESCE($4, graph_data),
           updated_at = $5
       WHERE id = $6
       RETURNING id, name, description, type, graph_data as "graphData", 
                 owner_id, created_at as "createdAt", updated_at as "updatedAt"`,
      [
        data.name,
        data.description,
        data.type,
        data.graphData ? JSON.stringify(data.graphData) : null,
        now,
        id,
      ],
    );
    return { ...result.rows[0], graphData: data.graphData || existing.graphData, tags: data.tags || existing.tags };
  }

  async remove(id: string): Promise<boolean> {
    const result = await this.db.query(
      "DELETE FROM templates WHERE id = $1",
      [id],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async cloneAsDocument(templateId: string, userId: string): Promise<any> {
    const template = await this.findById(templateId);
    if (!template) throw new NotFoundException('Template not found');

    const { Client } = require('pg');
    const docClient = new Client({ connectionString: process.env.DATABASE_URL });
    await docClient.connect();
    
    try {
      const result = await docClient.query(
        `INSERT INTO documents (id, owner_id, name, description, type, status, schema_version, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'draft', '1.0', NOW(), NOW())
         RETURNING id, name as title, description, type, status, created_at as "createdAt", updated_at as "updatedAt"`,
        [
          userId,
          `${template.name} (副本)`,
          template.description,
          template.type,
        ],
      );
      const doc = result.rows[0];

      if (template.graphData && Object.keys(template.graphData).length > 0) {
        const contentJson = JSON.stringify(template.graphData);
        await docClient.query(
          `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, LENGTH($2), md5($2), 1, NOW(), NOW())`,
          [doc.id, contentJson],
        );
      }

      return { ...doc, graphData: template.graphData };
    } finally {
      await docClient.end();
    }
  }

  async quit(): Promise<void> {
    await this.db.end();
  }
}
