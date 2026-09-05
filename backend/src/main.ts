import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

/** CORS 来源：读 FRONTEND_URL（逗号分隔可多个）。含 * 或未配置 → 回显全部来源（等同全开）。 */
function corsOriginFromEnv(): boolean | string[] {
  const raw = (process.env.FRONTEND_URL ?? '').trim();
  if (!raw || raw.includes('*')) return true;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    prefix: 'v',
    defaultVersion: '1',
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({ origin: corsOriginFromEnv() });
  // WebSocket 实时推送（M6.3.1：锁状态变更）
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(process.env.PORT ?? 3000);
  console.log(`Server running on http://localhost:${process.env.PORT ?? 3000}`);
}
 bootstrap();
