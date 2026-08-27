import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);
  private db: Client;

  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('Export service DB connection failed:', err.message),
      );
    }
  }

  /**
   * 导出为 LSD 文件（Logic Studio 原生格式）
   */
  async exportAsLSD(documentId: string): Promise<{ downloadUrl: string; content: any }> {
    const result = await this.db.query(
      `SELECT content_json FROM document_contents 
       WHERE document_id = $1 
       ORDER BY version DESC LIMIT 1`,
      [documentId],
    );

    if (!result.rows.length) {
      throw new Error('Document not found');
    }

    const content = JSON.parse(result.rows[0].content_json);

    return {
      downloadUrl: `/api/export/${documentId}.lsd`,
      content,
    };
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
