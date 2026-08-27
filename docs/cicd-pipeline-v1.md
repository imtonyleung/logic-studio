# CI/CD 流水线设计 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、流水线总览

```
开发者推送代码
      │
      ▼
┌─────────────────────────────────────────────────────┐
│  Step 1: 触发（Push / Pull Request）                 │
│  branch 过滤：main / release/* 走全量流水线          │
│  feature/* 走轻量流水线                              │
└─────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────┐
│  Step 2: 代码检查                                     │
│  - ESLint / Prettier（前端）                         │
│  - TypeScript 类型检查（前后端）                       │
│  - SonarQube 静态分析（可选）                         │
└─────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────┐
│  Step 3: 构建                                         │
│  - pnpm build:frontend（Vite 生产构建）              │
│  - pnpm build:backend（TypeScript 编译）              │
│  - pnpm build:desktop（Electron 打包）               │
└─────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────┐
│  Step 4: 测试                                         │
│  - vitest run（单元测试 + 集成测试）                  │
│  - cypress run（E2E，仅 main/release 分支）           │
│  - k6 run（性能基线，仅 main 分支）                   │
└─────────────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────────────┐
│  Step 5: 部署                                         │
│  - main 分支 → Staging 环境                          │
│  - release/* 标签 → Production 环境                  │
│  - desktop 产物 → S3/CDN（桌面客户端下载）            │
└─────────────────────────────────────────────────────┘
```

---

## 二、分支策略

| 分支 | 用途 | 流水线 |
|------|------|--------|
| `main` | 主干开发，每日构建 | 全量（代码检查 + 构建 + 测试 + 部署 Staging） |
| `release/v*` | 发版分支 | 全量 + E2E + 性能测试 → 部署 Production |
| `feature/*` | 功能开发 | 轻量（ESLint + TypeScript + 单元测试） |
| `hotfix/*` | 紧急修复 | 全量（跳过 E2E，加急部署） |

**保护规则：**
- `main` 分支禁止直接推送，必须通过 PR
- PR 需至少 1 人 Review + 所有 CI 检查通过
- `release/*` 分支只能通过 PR 合入 `main`

---

## 三、流水线配置（GitHub Actions 示例）

### 3.1 通用构建任务

```yaml
# .github/workflows/ci.yml
name: CI Pipeline

on:
  push:
    branches: [main, 'release/v*']
  pull_request:
    branches: [main]

jobs:
  check-and-test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: test
        ports: ['5432:5432']
      redis:
        image: redis:7
        ports: ['6379:6379']
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm run lint
      - run: pnpm run typecheck
      - run: pnpm run test:unit
      - run: pnpm run test:integration
      - run: pnpm run build
```

### 3.2 E2E 测试（仅 main 和 release 分支）

```yaml
# .github/workflows/e2e.yml
name: E2E Tests

on:
  push:
    branches: [main, 'release/v*']

jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build
      - run: npx cypress run --browser chrome
```

### 3.3 桌面客户端构建（仅 release 标签）

```yaml
# .github/workflows/desktop-build.yml
name: Desktop Build

on:
  push:
    tags: ['v*']

jobs:
  build-desktop:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build:desktop
      - uses: actions/upload-artifact@v4
        with:
          name: logicstudio-desktop-${{ matrix.os }}
          path: dist-desktop/
```

### 3.4 生产部署（仅 release 标签）

```yaml
# .github/workflows/deploy-prod.yml
name: Deploy to Production

on:
  push:
    tags: ['v*']

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm run build
      - run: ./scripts/deploy.sh
        env:
          DOCKER_REGISTRY: ${{ secrets.DOCKER_REGISTRY }}
          DB_CONNECTION: ${{ secrets.DB_CONNECTION }}
          JWT_SECRET: ${{ secrets.JWT_SECRET }}
```

---

## 四、部署目标与环境

| 环境 | URL | 触发条件 | 数据 |
|------|-----|---------|------|
| Dev | 开发者本机 | 手动 | 本地 PostgreSQL/Redis |
| Staging | `staging.logicstudio.app` | main 分支合并 | 独立测试数据库 |
| Production | `logicstudio.app` | release 标签 | 生产数据库 |

**Staging 用途**：人工验收、E2E 回归、预发布验证。
**Production 用途**：正式用户使用，每次发布需至少保留一个旧版本回滚能力。

---

## 五、桌面客户端发布

| 平台 | 构建系统 | 分发方式 |
|------|---------|---------|
| Windows | Electron builder（NSIS） | 内置 auto-updater → GitHub Releases |
| macOS | Electron builder（DMG） | Gatekeeper 签名 + DMG 下载 |
| Linux | Electron builder（AppImage） | GitHub Releases 下载 |

**发布流程**：
1. 创建 `v1.0.0` 标签 → CI 自动构建三个平台包
2. 产物上传至 GitHub Releases
3. Electron auto-updater 检测最新版本，用户端静默更新

---

## 六、安全门禁

| 检查项 | 工具 | 策略 |
|--------|------|------|
| 依赖漏洞 | `pnpm audit` | 高危漏洞阻断流水线 |
| License 合规 | `license-checker` | 阻断 copyleft 许可证引入 |
| Secret 扫描 | `trufflehog` / `gitleaks` | 阻断硬编码密钥提交 |
| 镜像安全（Docker） | `grype` | 仅警告，不阻断（可选） |

---

## 七、回滚策略

| 场景 | 回滚方式 |
|------|---------|
| 后端服务异常 | 切流至上一 Docker 镜像（k8s rolling rollback） |
| 前端构建错误 | GitHub Actions 重新运行成功版本 |
| 桌面客户端发布错误 | 暂停 auto-updater，引导用户手动下载安装旧版本 |
| 数据库迁移失败 | 执行反向 migration，恢复前一个 schema 版本 |

---

*本方案基于 GitHub Actions，若切换至其他平台（GitLab CI / Azure DevOps），逻辑等效迁移即可。*
