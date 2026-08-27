import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

export interface DocumentSearchResult {
  id: string;
  title: string;
  description?: string;
  type: string;
  tags?: string[];
  owner_id: string;
  owner_name?: string;
  thumbnail?: string;
  created_at: Date;
  updated_at: Date;
  score?: number;
}

@Injectable()
export class DocumentSearchService {
  private readonly logger = new Logger(DocumentSearchService.name);
  private db: Client;

  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('Search service DB connection failed:', err.message),
      );
    }
  }

  /**
   * 文档列表搜索
   */
  async searchDocuments(
    userId: string,
    query?: string,
    type?: string,
    tags?: string[],
    page = 1,
    pageSize = 20,
  ): Promise<{ documents: DocumentSearchResult[]; total: number }> {
    const offset = (page - 1) * pageSize;

    // 构建 WHERE 条件
    const conditions = ['(owner_id = $1 OR status = \'published\')'];
    const params: any[] = [userId];
    let paramIndex = 2;

    if (query) {
      // 使用 ILIKE 进行模糊搜索（支持中文）
      conditions.push(`(name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`);
      params.push(`%${query}%`);
      paramIndex++;
    }

    if (type) {
      conditions.push(`type = $${paramIndex}`);
      params.push(type);
      paramIndex++;
    }

    if (tags && tags.length > 0) {
      conditions.push(`tags @> $${paramIndex}`);
      params.push(tags);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // 查询总数
    const countResult = await this.db.query(
      `SELECT COUNT(*) as count FROM documents WHERE ${whereClause}`,
      params,
    );
    const total = parseInt(countResult.rows[0]?.count || '0', 10);

    // 查询文档列表
    const result = await this.db.query(
      `SELECT 
         d.id, d.name as title, d.description, d.type, d.tags,
         d.owner_id, u.username as owner_name,
         d.thumbnail_url as thumbnail,
         d.created_at, d.updated_at
       FROM documents d
       LEFT JOIN users u ON d.owner_id = u.id
       WHERE ${whereClause}
       ORDER BY d.updated_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, pageSize, offset],
    );

    return {
      documents: result.rows,
      total,
    };
  }

  /**
   * 文档内内容搜索（节点 label 搜索）
   */
  async searchContent(
    documentId: string,
    query: string,
    userId: string,
  ): Promise<{ nodeId: string; labelText: string; matchType: string }[]> {
    // 从 document_contents 中解析 JSON 并搜索
    const result = await this.db.query(
      `SELECT content_json FROM document_contents 
       WHERE document_id = $1 
       ORDER BY version DESC 
       LIMIT 1`,
      [documentId],
    );

    if (!result.rows.length) {
      return [];
    }

    const content = result.rows[0].content_json;
    const matches: { nodeId: string; labelText: string; matchType: string }[] = [];

    // 搜索节点
    if (content.nodes) {
      for (const node of content.nodes) {
        if (node.label?.toLowerCase().includes(query.toLowerCase())) {
          matches.push({
            nodeId: node.id,
            labelText: node.label,
            matchType: 'node',
          });
        }
      }
    }

    // 搜索连线
    if (content.edges) {
      for (const edge of content.edges) {
        if (edge.label?.toLowerCase().includes(query.toLowerCase())) {
          matches.push({
            nodeId: edge.id,
            labelText: edge.label,
            matchType: 'edge',
          });
        }
      }
    }

    return matches;
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
