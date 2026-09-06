import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

/**
 * 连接命名（label），自由文本，不再限定枚举（借鉴金鳞池 llm_settings.label）。
 * 用户的每条配置只需「命名 + base_url + api_key + model」即可工作 ——
 * 协议统一按 OpenAI Chat Completions 兼容端点处理（AiProviderFactory 对未知命名
 * 会 fallback 到 OpenAiProvider，实际协议由 base_url + model 决定）。
 */
export type AiProvider = string;
export interface AiTokenConfig { provider: AiProvider; baseUrl?: string; model?: string; }
export interface UserAiToken { id: string; userId: string; provider: AiProvider; baseUrl?: string; model?: string; createdAt: Date; updatedAt: Date; lastUsedAt?: Date; usageCount: number; }

@Injectable()
export class AiTokenManager {
  private readonly logger = new Logger(AiTokenManager.name);
  private db: Client;
  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      void this.db.connect().catch((err) => {
        this.logger.error('DB connect error:', err.message);
      });
    }
  }

  /**
   * 保存（新增或编辑）一条配置并置为「使用中」：本条 is_active=true，同用户其它行一律置 false
   * （借鉴金鳞池 PUT /llm/settings 语义：最新保存/编辑的配置即为当前生效配置）。
   * 用 CTE 保证两处更新原子完成；同 name 按 upsert 覆盖。
   */
  async setToken(userId: string, provider: AiProvider, apiKey: string, config: AiTokenConfig | {} = {}): Promise<UserAiToken> {
    if (!this.db) throw new Error('Database not connected');
    const now = new Date();
    const r = await this.db.query(
      `WITH deactivate_others AS (
         UPDATE user_ai_tokens SET is_active=false WHERE user_id=$1 AND provider<>$2 AND is_active=true
       ),
       upsert AS (
         INSERT INTO user_ai_tokens (id,user_id,provider,base_url,model,api_key,created_at,updated_at,usage_count,is_active)
         VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,0,true)
         ON CONFLICT (user_id,provider)
         DO UPDATE SET api_key=EXCLUDED.api_key,base_url=EXCLUDED.base_url,model=EXCLUDED.model,
                       updated_at=$7, is_active=true
         RETURNING
           id,user_id as "userId",provider,base_url as "baseUrl",model,
           created_at as "createdAt",updated_at as "updatedAt",usage_count as "usageCount",is_active as "isActive"
       )
       SELECT * FROM upsert`,
      [userId, provider, (config as any).baseUrl ?? null, (config as any).model ?? null, apiKey, now, now],
    );
    return r.rows[0];
  }

  /** 全部配置（含备用 is_active=false），列表页展示用；不含已物理删除的行 */
  async listAllTokens(userId: string): Promise<Array<UserAiToken & { isActive: boolean }>> {
    if (!this.db) return [];
    const r = await this.db.query(
      `SELECT id,user_id as "userId",provider,base_url as "baseUrl",model,
              created_at as "createdAt",updated_at as "updatedAt",last_used_at as "lastUsedAt",
              usage_count as "usageCount",is_active as "isActive"
       FROM user_ai_tokens WHERE user_id=$1 ORDER BY updated_at DESC`,
      [userId],
    );
    return r.rows;
  }

  async getTokenInfo(userId: string, provider: AiProvider): Promise<UserAiToken | null> {
    if (!this.db) return null;
    const r = await this.db.query(
      'SELECT id,user_id as "userId",provider,base_url as "baseUrl",model,created_at as "createdAt",updated_at as "updatedAt",last_used_at as "lastUsedAt",usage_count as "usageCount" FROM user_ai_tokens WHERE user_id=$1 AND provider=$2 AND is_active=true',
      [userId, provider],
    );
    return r.rows[0] || null;
  }

  /** 当前「使用中」的连接名列表（is_active=true，最近更新优先） */
  async listProviders(userId: string): Promise<string[]> {
    if (!this.db) return [];
    const r = await this.db.query(
      'SELECT provider FROM user_ai_tokens WHERE user_id=$1 AND is_active=true ORDER BY updated_at DESC',
      [userId],
    );
    return r.rows.map(x => x.provider);
  }

  /** 读取明文 api_key（仅在服务端内部使用，永不返回前端）。编辑时 Key 留空 = 保留旧 Key */
  async getAnyTokenKey(userId: string, provider: AiProvider): Promise<string | null> {
    if (!this.db) return null;
    const r = await this.db.query(
      'SELECT api_key FROM user_ai_tokens WHERE user_id=$1 AND provider=$2',
      [userId, provider],
    );
    return r.rows[0]?.api_key ?? null;
  }

  /** 读取明文 api_key（仅在服务端内部使用，永不返回前端） */
  async getDecrypteToken(userId: string, provider: AiProvider): Promise<{ token: string; baseUrl: string; model: string }> {
    if (!this.db) throw new Error("Database not connected");
    const r = await this.db.query(
      "SELECT api_key, base_url as \"baseUrl\", model FROM user_ai_tokens WHERE user_id=$1 AND provider=$2 AND is_active=true",
      [userId, provider]
    );
    if (!r.rows[0]) throw new Error("Token not found for user " + userId + ", provider " + provider);
    await this.db.query("UPDATE user_ai_tokens SET usage_count=usage_count+1,last_used_at=NOW() WHERE user_id=$1 AND provider=$2", [userId, provider]);
    return { token: r.rows[0].api_key ?? "", baseUrl: r.rows[0].baseUrl ?? "", model: r.rows[0].model ?? "" };
  }

  /** 把指定连接设为「使用中」（其它行 is_active=false）。目标行不存在则返回 false */
  async activateToken(userId: string, provider: AiProvider): Promise<boolean> {
    if (!this.db) return false;
    const exist = await this.db.query(
      'SELECT 1 FROM user_ai_tokens WHERE user_id=$1 AND provider=$2',
      [userId, provider],
    );
    if (!exist.rows[0]) return false;
    await this.db.query(
      'UPDATE user_ai_tokens SET is_active = (provider = $2), updated_at = NOW() WHERE user_id=$1',
      [userId, provider],
    );
    return true;
  }

  /** 删除配置（物理删除；删除当前使用中配置后系统回到「未配置」态，首登向导会再次弹出） */
  async deleteToken(userId: string, provider: AiProvider): Promise<boolean> {
    if (!this.db) return false;
    const r = await this.db.query(
      'DELETE FROM user_ai_tokens WHERE user_id=$1 AND provider=$2',
      [userId, provider],
    );
    return !!r.rowCount;
  }
}
