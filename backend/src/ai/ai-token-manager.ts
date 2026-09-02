import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

export type AiProvider = 'openai' | 'anthropic' | 'azure' | 'ollama' | 'custom';
export interface AiTokenConfig { provider: AiProvider; baseUrl?: string; model?: string; }
export interface UserAiToken { id: string; userId: string; provider: AiProvider; baseUrl?: string; model?: string; createdAt: Date; updatedAt: Date; lastUsedAt?: Date; usageCount: number; }

@Injectable()
export class AiTokenManager {
  private readonly logger = new Logger(AiTokenManager.name);
  private db: Client;
  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) { this.db = new Client({ connectionString: dbUrl }); }
  }

  async setToken(userId: string, provider: AiProvider, apiKey: string, config: AiTokenConfig | {} = {}): Promise<UserAiToken> {
    if (!this.db) throw new Error('Database not connected');
    const now = new Date();
    const r = await this.db.query(
      `INSERT INTO user_ai_tokens (id,user_id,provider,base_url,model,api_key,created_at,updated_at,usage_count)
       VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,0)
       ON CONFLICT (user_id,provider)
       DO UPDATE SET api_key=$5,base_url=$3,model=$4,updated_at=$7 RETURNING
         id,user_id as "userId",provider,base_url as "baseUrl",model,
         created_at as "createdAt",updated_at as "updatedAt",usage_count as "usageCount"`,
      [userId, provider, (config as any).baseUrl ?? null, (config as any).model ?? null, apiKey, now, now],
    );
    return r.rows[0];
  }

  async getTokenInfo(userId: string, provider: AiProvider): Promise<UserAiToken | null> {
    if (!this.db) return null;
    const r = await this.db.query(
      'SELECT id,user_id as "userId",provider,base_url as "baseUrl",model,created_at as "createdAt",updated_at as "updatedAt",last_used_at as "lastUsedAt",usage_count as "usageCount" FROM user_ai_tokens WHERE user_id=$1 AND provider=$2 AND is_active=true',
      [userId, provider],
    );
    return r.rows[0] || null;
  }

  async listProviders(userId: string): Promise<string[]> {
    if (!this.db) return [];
    const r = await this.db.query('SELECT DISTINCT provider FROM user_ai_tokens WHERE user_id=$1 AND is_active=true', [userId]);
    return r.rows.map(x => x.provider);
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

  async deleteToken(userId: string, provider: AiProvider): Promise<void> {
    if (!this.db) return;
    await this.db.query("UPDATE user_ai_tokens SET is_active=false WHERE user_id=$1 AND provider=$2", [userId, provider]);
  }
}
