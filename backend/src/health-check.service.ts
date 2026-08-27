import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * 启动时校验必填环境变量，缺项或缺陷则终止进程。
 * 避免服务在配置不全时静默运行，排错成本过高。
 */
@Injectable()
export class HealthCheckService implements OnApplicationBootstrap {
  private readonly logger = new Logger(HealthCheckService.name);

  constructor(private configService: ConfigService) {}

  onApplicationBootstrap() {
    const errors: string[] = [];

    // 1. DATABASE_URL — 必须有
    const dbUrl = this.configService.get<string>('DATABASE_URL');
    if (!dbUrl) {
      errors.push('DATABASE_URL is required but not set');
    } else if (!dbUrl.startsWith('postgresql://')) {
      errors.push(`DATABASE_URL must start with postgresql://, got: ${dbUrl.slice(0, 20)}...`);
    }

    // 2. JWT_SECRET — 必须有且至少 32 字符
    const jwtSecret = this.configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      errors.push('JWT_SECRET is required but not set');
    } else if (jwtSecret.length < 32) {
      errors.push(
        `JWT_SECRET too short (${jwtSecret.length} chars). Minimum 32 characters. ` +
        `Generate one with: openssl rand -hex 32`,
      );
    }

    // 3. AI_ENCRYPTION_KEY — 必须有且至少 32 字节（64 hex 字符）
    const encKey = this.configService.get<string>('AI_ENCRYPTION_KEY');
    if (!encKey) {
      errors.push('AI_ENCRYPTION_KEY is required but not set');
    } else if (encKey.length < 64) {
      errors.push(
        `AI_ENCRYPTION_KEY too short (${encKey.length} hex chars). ` +
        `Minimum 64 hex characters (32 bytes). ` +
        `Generate one with: openssl rand -hex 32`,
      );
    }

    // 4. MINIO_ENDPOINT — 必须有
    const minioEndpoint = this.configService.get<string>('MINIO_ENDPOINT');
    if (!minioEndpoint) {
      errors.push('MINIO_ENDPOINT is required but not set');
    }

    if (errors.length > 0) {
      this.logger.error('❌ Startup validation failed:\n' + errors.map((e) => `  • ${e}`).join('\n'));
      process.exit(1);
    }

    this.logger.log('✅ All required environment variables validated');
    this.logger.log(`🔑 JWT_SECRET: ${jwtSecret!.length} chars`);
    this.logger.log(`🔐 AI_ENCRYPTION_KEY: ${encKey!.length} hex chars`);
  }
}
