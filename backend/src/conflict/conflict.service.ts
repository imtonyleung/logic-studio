import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

export interface ConflictResult {
  resolved: boolean;
  method: 'merge' | 'overwrite' | 'manual' | 'server-wins' | 'client-wins' | 'deep-merge';
  newContent?: any;
  oldContent?: any;
  message?: string;
}

@Injectable()
export class ConflictService {
  private readonly logger = new Logger(ConflictService.name);
  private db: Client;

  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('Conflict service DB connection failed:', err.message),
      );
    }
  }

  /**
   * 检测冲突
   * 当用户尝试保存时，检查文档自锁定后是否有其他修改
   */
  async detectConflict(
    documentId: string,
    lockedAt: Date,
    currentUserId: string,
  ): Promise<boolean> {
    const result = await this.db.query(
      `SELECT COUNT(*) as count FROM document_contents
       WHERE document_id = $1 AND updated_at > $2`,
      [documentId, lockedAt],
    );

    // 如果锁定时间后有修改，则存在冲突
    const hasConflict = parseInt(result.rows[0].count, 10) > 0;

    // 检查是否是同一用户（如果是自己修改的不算冲突）
    if (hasConflict) {
      const updateResult = await this.db.query(
        `SELECT owner_id FROM documents WHERE id = $1`,
        [documentId],
      );
      // 如果是所有者自己修改的，不算冲突
      if (updateResult.rows[0].owner_id === currentUserId) {
        return false;
      }
    }

    return hasConflict;
  }

  /**
   * 处理冲突（合并策略）
   * 简单的字段级合并：服务器版本保留，客户端新增节点/连线
   */
  async mergeContents(
    serverContent: any,
    clientContent: any,
    options: { mergeStrategy?: 'server-wins' | 'client-wins' | 'deep-merge' } = {},
  ): Promise<ConflictResult> {
    const strategy = options.mergeStrategy || 'server-wins';

    if (strategy === 'server-wins') {
      // 服务器版本优先
      return {
        resolved: true,
        method: 'server-wins',
        newContent: serverContent,
        oldContent: clientContent,
        message: '服务器版本已覆盖客户端修改',
      };
    }

    if (strategy === 'client-wins') {
      // 客户端版本优先
      return {
        resolved: true,
        method: 'client-wins',
        newContent: clientContent,
        oldContent: serverContent,
        message: '客户端版本已覆盖服务器修改',
      };
    }

    // 深度合并
    const merged = this.deepMerge(serverContent, clientContent);
    return {
      resolved: true,
      method: 'deep-merge',
      newContent: merged,
      oldContent: clientContent,
      message: '已自动合并冲突',
    };
  }

  /**
   * 请求手动解决冲突
   */
  async requestManualResolve(
    documentId: string,
    conflictId: string,
  ): Promise<{ conflictId: string; status: 'pending' }> {
    // 记录冲突到 database（简化实现）
    this.logger.log(`Manual resolution requested for ${conflictId}`);
    return { conflictId, status: 'pending' };
  }

  /** 深度合并两个 JSON 对象 */
  private deepMerge(target: any, source: any): any {
    const result = { ...target };

    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = this.deepMerge(result[key] || {}, source[key]);
      } else if (Array.isArray(source[key]) && Array.isArray(result[key])) {
        // 数组合并：去重（按 ID）
        const targetIds = new Set(result[key].map((item: any) => item.id));
        const mergedArray = [...result[key]];
        for (const item of source[key]) {
          if (!targetIds.has(item.id)) {
            mergedArray.push(item);
          }
        }
        result[key] = mergedArray;
      } else {
        result[key] = source[key];
      }
    }

    return result;
  }

  /**
   * 保存冲突解决结果
   */
  async saveConflictResolution(
    documentId: string,
    resolutionContent: any,
    userId: string,
  ): Promise<void> {
    const contentJson = JSON.stringify(resolutionContent);
    await this.db.query(
      `INSERT INTO document_contents (id, document_id, content_json, content_size, etag, version, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, LENGTH($2), md5($2), 
               (SELECT MAX(version) FROM document_contents WHERE document_id = $1) + 1, NOW(), NOW())`,
      [documentId, contentJson],
    );
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
