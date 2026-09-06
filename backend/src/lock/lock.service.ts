import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface LockInfo {
  documentId: string;
  userId: string;
  username?: string;
  lockedAt: Date;
  expiresAt: Date;
  ttl: number;
}

@Injectable()
export class LockService {
  private readonly logger = new Logger(LockService.name);
  private redis: Redis;
  private readonly DEFAULT_TTL = 900;

  constructor(private configService: ConfigService) {
    const redisHost = this.configService.get('REDIS_HOST', 'localhost');
    const redisPort = this.configService.get<number>('REDIS_PORT', 6379);
    this.redis = new Redis({
      host: redisHost,
      port: redisPort,
      maxRetriesPerRequest: 3,
    });

    this.redis.on('error', (err) =>
      this.logger.error(`Redis error: ${err.message}`),
    );
    this.redis.on('connect', () => this.logger.log('Redis connected'));
  }

  private key(documentId: string): string {
    return `lsd:lock:${documentId}`;
  }

  async tryAcquire(
    documentId: string,
    userId: string,
    username?: string,
    ttl = this.DEFAULT_TTL,
  ): Promise<{ success: boolean; lock?: LockInfo; conflict?: LockInfo }> {
    const now = Math.floor(Date.now() / 1000);
    const key = this.key(documentId);

    const result = await this.redis.set(key, JSON.stringify({ userId, username, acquiredAt: now }), 'EX', ttl, 'NX');

    if (result === 'OK') {
      const expiresAt = new Date((now + ttl) * 1000);
      return {
        success: true,
        lock: { documentId, userId, username, lockedAt: new Date(now * 1000), expiresAt, ttl },
      };
    }

    const raw = await this.redis.get(key);
    if (raw) {
      const info = JSON.parse(raw);
      const ttlRemaining = await this.redis.ttl(key);

      // 幂等放行：现存锁属于请求者本人（刷新/重进/双标签/页面内重复检查）→ 视为已持有并续期。
      // 否则同一用户会被自己上次未释放的残锁锁在门外（403 → 前端只读），直至 TTL 自然过期。
      if (info.userId === userId) {
        await this.redis.set(key, JSON.stringify({ userId, username, acquiredAt: now }), 'EX', ttl);
        const extendedTtl = await this.redis.ttl(key);
        return {
          success: true,
          lock: {
            documentId,
            userId,
            username,
            lockedAt: new Date(now * 1000),
            expiresAt: new Date((now + extendedTtl) * 1000),
            ttl: extendedTtl,
          },
        };
      }

      return {
        success: false,
        conflict: {
          documentId,
          userId: info.userId,
          username: info.username,
          lockedAt: new Date(info.acquiredAt * 1000),
          expiresAt: new Date((info.acquiredAt + ttlRemaining) * 1000),
          ttl: ttlRemaining,
        },
      };
    }

    return { success: true };
  }

  async release(documentId: string, userId: string): Promise<boolean> {
    const key = this.key(documentId);
    const raw = await this.redis.get(key);
    if (!raw) return true;
    const info = JSON.parse(raw);
    if (info.userId !== userId) {
      throw new Error('UNAUTHORIZED_LOCK_RELEASE');
    }
    await this.redis.del(key);
    return true;
  }

  async extend(documentId: string, userId: string, ttl = this.DEFAULT_TTL): Promise<LockInfo | null> {
    const key = this.key(documentId);
    const raw = await this.redis.get(key);
    if (!raw) return null;
    const info = JSON.parse(raw);
    if (info.userId !== userId) {
      throw new Error('UNAUTHORIZED_LOCK_EXTEND');
    }
    await this.redis.expire(key, ttl);
    const ttlRemaining = await this.redis.ttl(key);
    return {
      documentId,
      userId: info.userId,
      username: info.username,
      lockedAt: new Date(info.acquiredAt * 1000),
      expiresAt: new Date((info.acquiredAt + ttlRemaining) * 1000),
      ttl: ttlRemaining,
    };
  }

  async getStatus(documentId: string): Promise<LockInfo | null> {
    const key = this.key(documentId);
    const raw = await this.redis.get(key);
    if (!raw) return null;
    const info = JSON.parse(raw);
    const ttlRemaining = await this.redis.ttl(key);
    return {
      documentId,
      userId: info.userId,
      username: info.username,
      lockedAt: new Date(info.acquiredAt * 1000),
      expiresAt: new Date((info.acquiredAt + ttlRemaining) * 1000),
      ttl: ttlRemaining,
    };
  }

  async forceClear(documentId: string): Promise<void> {
    await this.redis.del(this.key(documentId));
  }

  async quit(): Promise<void> {
    await this.redis.quit();
  }
}
