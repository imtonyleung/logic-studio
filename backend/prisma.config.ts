// Prisma 7 配置（连接 URL 必须移出 schema.prisma，放在此处）
// 供 migrate/generate/introspect 等 CLI 命令读取 datasource.url。
// 运行时应用不走 Prisma Client（后端用原生 pg），此 URL 仅迁移启动时使用。
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
