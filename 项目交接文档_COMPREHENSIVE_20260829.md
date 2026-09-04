# Logic Studio（思图）项目全量交接文档

> **生成日期**：2026-08-29（周六）
> **当前版本**：v0.1.5
> **测试状态**：125 passed（9 个测试文件）
> **项目状态**：M0~M9 主线完成，M12 部分完成，P0 基本收尾

---

## 一、项目概述

**Logic Studio（思图）** 是一款新一代流程图工具，支持 Web + 桌面 + 移动 + 私有化四种形态。核心特色：

- **4+1 图类型**：流程图 flowchart、结构图 structure、时序图 sequence、状态机 stateMachine、随手画 freeform
- **自研 SVG 渲染引擎**，支持 Canvas 大图模式（5000 节点目标）
- **AI 双路线**（BYOK 模式）：路线 A 导入文档→AI 出图→审核，路线 B 手绘→AI 辅助
- **排他锁协作**：单图单编辑者，Redis 存储锁
- **全格式导出/导入**：PNG/SVG/PDF/LSD/Mermaid/PlantUML/Visio

**项目根目录**：`c:\Users\Dtinsure\Documents\ChatGPT\流程图软件设计`

---

## 二、产品命名与定位

| 项目 | 值 |
|------|-----|
| 中文名 | **思图** |
| 英文名 | **Logic Studio** |
| 文件格式 | `.lsd`（原 `.flowchart` 已全部迁移） |
| 包名/域名 | 全部统一为 Logic Studio / 思图 |
| 项目代号 | 流程图软件 |

**产品类型**：全功能一次性交付，不做 MVP 切片，9 大功能模块全做。

---

## 三、项目里程碑规划与进度

依据 `GLOBAL_PLAN_M0_M12.md`（V1.1，2026-08-27 更新），按 **12 个里程碑** 建设，双主线并行：

```
M0 工程基座
 │
 ├─────────────── 前端主线 ───────────────────┐
 │ M1 文档模型与编辑器内核（地基）              │
 │   ↓                                        │
 │ M2 图类型语义与校验                          │
 │   ↓                                        │
 │ M3 双模式编辑（CodeMirror 6+DSL 双向同步）   │
 │   ↓                                        │
 │ M4 查看器交互（Viewer）                      │
 │   ↓                                        │
 │ M7 导出与交付                                │
 │   ↓                                        │
 │ M8 导入与格式兼容                            │
 │   ↓                                        │
 │ M9 AI 能力（BYOK 双路线）                    │
 │                                             │
 ├─────────────── 后端主线（与前端并行）─────────┤
 │ M5 后端服务层（SaaS 基座）                    │
 │   ↓                                        │
 │ M6 协作与版本                                │
 │                                             │
 ├─────────────── 收尾 ────────────────────────┤
 │ M10 安全与隐私（横切）                        │
 │ M11 部署形态（Web/桌面/移动/私有化）           │
 │ M12 打磨与发布                                │
 └─────────────────────────────────────────────┘
```

### 建设范围（基于审计清单 158 项）

| 状态 | 数量 | 处理 |
|------|------|------|
| ✅ 已实现 | 14 | 审计核验后保留 |
| 🟡 示例已实现（待整合） | 21 | 在对应里程碑中整合为正式产品能力 |
| 🔜 已采纳待实现 | 105 | 全部纳入建设计划 |
| ⏸️ 暂缓 | 15 | 不纳入本期建设 |
| ❌ 不采纳 | 2 | 不做（13.1.3 品牌抓取） |
| **合计** | **158** | **本期建设 140 项** |

---

## 四、完成状态总览

### 4.1 里程碑进度快照

| 里程碑 | 状态 | 完成内容 | 待做/备注 |
|--------|------|---------|-----------|
| **M0** 工程基座 | ✅ **已完成** 08-27 | Monorepo + Docker 三件套（PostgreSQL/Redis/MinIO）+ CI + 测试基座 + API 版本策略 | — |
| **M1** 编辑器内核 | 🟡 **基本完成** | 画布/节点/连线/撤销/批量/对齐/连线/泳道/自定义/文本适配/几何库/图例/布局报告/样式控制 | 模板库(1.1.4)、视觉分层(1.4.3~1.4.5)待后续迭代 |
| **M2** 语义与校验 | 🟡 **基本完成** | 5 类图校验 + render-audit（F3 已接通） | 自动布局正式集成 |
| **M3** 双模式编辑 | 🔜 **待开发** | — | CodeMirror 6 大工作量 |
| **M4** 查看器交互 | 🟡 **骨架** | 平移/缩放/搜索/BFS | 深链/语义面板/演示 |
| **M5** 后端服务层 | 🟡 **骨架** | Auth/CRUD/MinIO/搜索/健康检查 | 权限完善 |
| **M6** 协作与版本 | 🔜 **待开发** | 锁后端完成 | 前端接入 + 版本面板 |
| **M7** 导出与交付 | 🟡 **完成** | PNG/SVG/PDF/LSD ✅ | Word/PPT/Visio |
| **M8** 导入与格式 | 🔜 **待开发** | Visio/Mermaid/PlantUML PoC | 正式实现 |
| **M9** AI 能力 | 🟡 **部分** | BYOK+多Provider+Token加密 ✅ | 闭环(A/B路线) |
| **M10** 安全 | ⏸️ **暂缓** | TLS1.3 ✅ | 全部暂缓 |
| **M11** 部署形态 | ⏸️ **暂缓** | PWA 基础 ✅ | 全部暂缓 |
| **M12** 打磨发布 | 🟡 **部分** | UI Token化 + 120+硬编码替换 + 明暗双主题 ✅ | 快捷键/引导/性能 |

### 4.2 M1 编辑器内核详情（波次 1-4 全部完成）

| 子模块 | 状态 | 说明 |
|--------|------|------|
| M1-1 文档模型层 | ✅ | LSD JSON 模型、IO、验证、迁移 |
| M1-2 编辑器内核 | ✅ | 命令历史、增删改节点/边/页 |
| M1-3 视图桥接 | ✅ | Page → ViewNode/ViewEdge 转换 |
| M1-4 渲染引擎 | ✅ | React Flow + Canvas 大图模式（zrender） |
| M1-5 画布交互 | ✅ | 标尺、参考线、网格、吸附（6px）、等距分布 |
| M1-6 智能连线 | ✅ | 正交路由、贝塞尔曲线、4 端口锚点、6 种箭头、流动动画 |
| M1-7 批量操作 | ✅ | 格式刷、批量对齐命令、分布 |
| M1-8 形状体系 | ✅ | ShapePanel 扩展至 18+ 形状、predefinedProcess 子流程 |
| M1-9 样式与视觉 | ✅ | 主题系统（4 预设）、属性面板增强（填充/边框/字号/字重） |
| M1-10 既有能力整合 | ✅ | 清理依赖、统一导出 |
| M1-11 测试与回归 | ✅ | 38 个测试全绿 |

### 4.3 M2 语义与校验详情

| 子模块 | 文件 | 说明 |
|--------|------|------|
| 语义校验器 | `semantic-validator.ts` | 5 类图校验（wf-* / arch-* / sm-* / seq-*） |
| 渲染自检 | `render-audit.ts` | 8 种检测项（溢出/碰撞/连线穿过/对比度/字号/点击面积等） |
| 布局引擎 | `layout-engine.ts` | elkjs + dagre 双算法 |
| 校验面板 | `ValidationReportPanel.tsx` | 双 Tab（系统校验/AI校验+渲染自检） |
| 连接 | `FlowchartEditor.tsx` | F3 快捷键 + 绿点视觉校验按钮 |

### 4.4 M8+M9 导入与 AI 详情

**M8 导入**（后端层，已实现）：
- `import-visio/`：`.vsdx` XML 解析器，提取 Shape/Connect 映射到 LS-IR Node/Edge
- `import-mermaid/`：Mermaid 流程图/时序图解析器，支持 subgraph
- `import-plantuml/`：PlantUML 流程图/时序图解析器
- `import/`：统一导入服务 API `POST /api/ai/import/upload`（支持 .vsdx/.mmd/.puml）

**M9 AI 能力**（后端层，已实现）：
- `ai/`：AI 模块（BYOK + 多 Provider + Token 加密）
- 支持 OpenAI 兼容接口（多厂商可切换）
- 推荐模型由前端页面渲染展示
- `ai-token-management-v1.md`：Token 管理规范
- `ai-fallback-scheme-v1.md`：降级方案

### 4.5 0828~0829 落地确认项

| 功能点 | 状态 | 落地位置 |
|--------|------|---------|
| 1.3.3 文本适配（方案C） | ✅ | `text-measure.ts`（measure注入 + lines[] + LOD + tspan） |
| 1.3.4 几何库 | ✅ | `geometry.ts` + `geometry.test.ts` |
| 1.3.5 图例自动生成 | ✅ v0.1.5 | `legend.ts` + `legend.test.ts`（7 用例），CanvasStage 右下角+工具栏开关 |
| 1.3.6 布局报告 | ✅ | 间距≥8px/对齐/偏移/溢出校验 |
| 1.3.7 桌面可读性 | ✅ | 最小字号/可点击面积/对比度检查 |
| P0-2 渲染自检流水线 | ✅ **已接通** | FlowchartEditor: auditRender + F3 + 绿点按钮 + ValidationReportPanel |
| UI Token 化 | ✅ | 120+ 硬编码替换，`--lsd-*` CSS Token，浅色/深色+4 预设联动 |
| 1.4.1 属性编辑 | ✅ | 填充/边框/文字对齐/字号/字重/删除 |
| 1.4.2 内置主题 | ✅ | classic/signal-flow/blueprint/editorial + 明暗双主题 |
| 1.2.2 智能对齐 | ✅ | 拖拽入命令历史、RAF 节流、网格/边缘吸附(6px)、提示线、等距分布 |
| 1.2.3 智能连线 | ✅ | 4 端口锚点、6 种箭头、流动动画、正交布线、端口拖线、连线样式切换 |
| 1.3.1 泳道绘制 | ✅ | lanes/phases 模型、泳道头 30px、拖拽限界、校验 |

---

## 五、遗留项清单（P0-P3）

### P0 级（阻塞上线）

| 编号 | 遗留项 | 现状 | 工作量 | 优先级 |
|------|--------|------|--------|--------|
| P0-3 | **协作锁前端完整对接** |  Editor.tsx 仍用 setInterval(checkLock,10000) 轮询；LockManager/LockBanner/ConflictModal 已就绪未接线 | 小（组件已齐） | **最高** |

### P1 级（体验核心）

| 编号 | 遗留项 | 说明 |
|------|--------|------|
| P1-1 | 主题预设整合到编辑器 UI | ThemeSelector 已写好但未接入 FlowchartEditor |
| P1-2 | 右键菜单 / 快捷键完善 / 切换按钮 / 分屏 / 冲突检测 UI | 部分已有，需完善 |
| P1-3 | Viewer 深链(#focus/#route等) / 语义面板 / 引导视图 / 演示章节化 | 全部未实现 |
| P1-4 | 自动布局正式集成 | elkjs/dagre PoC 已有 |

### P2 级（竞争力）

| 编号 | 遗留项 | 说明 |
|------|--------|------|
| P2-1 | 版本历史面板 / Delta 三视图 / 回滚 / 命名 / 审计日志 | 全部未实现 |
| P2-2 | AI 路线 A/B 完整闭环 | 文档理解→出图→审核→修改；草图辅助→提示修改 |
| P2-3 | Mermaid/PlantUML 反向 / Visio 导出 / iframe 嵌入 | 全部未实现 |
| P2-4 | 无障碍(ARIA/键盘/reduced-motion) / i18n | 全部未实现 |

### P3 级（锦上添花）

| 编号 | 遗留项 | 说明 |
|------|--------|------|
| P3-1 | CodeMirror 6 代码模式 + 双向同步 | 大工作量 |
| P3-2 | 语义护照完整实现 / 复制 PNG 到剪贴板 | 全部未实现 |
| P3-3 | Word/PPT 导出 / 交互式 HTML 导出正式化 | 全部未实现 |
| P3-4 | Excel/CSV 数据驱动 / HTML 反向导入 | 全部未实现 |

### 其他待做

- M1 1.1.4 行业模板库（方案A 已定，纯数据工作，8~10 个模板）
- 待决策项：HTML 导出交互标准、5000 节点性能基线、Web SaaS vs 桌面

---

## 六、项目文件结构总览

```
c:\Users\Dtinsure\Documents\ChatGPT\流程图软件设计\
├── GLOBAL_PLAN_M0_M12.md              ← 全局建设计划（V1.1，路线图）
├── M0_M9_TODO_LIST.md                 ← M0-M9 待办列表
├── 项目交接文档_COMPREHENSIVE_20260829.md  ← 本文档
├── CHANGELOG.md                       ← 版本变更日志
├── handover_流程图软件_20260825.md     ← 旧版交接文档（历史参考）
├── README.md                          ← 项目 README
│
├── 流程图软件功能列表_V3_20160825.md   ← V3.5 定稿功能列表（158 项）
├── 流程图软件功能需求_V2_20160825.md   ← V2 功能需求
├── 流程图软件功能需求.md               ← 原始功能需求
├── 流程图软件技术架构_V1_20160825.md   ← V1.6 技术架构方案
├── 流程图软件对比分析.md               ← 竞品对比分析
├── 文档审核报告_V3.2_20160825.md       ← 文档审核报告
│
├── schema/                            ← 数据模型 & 语义 Schema
│   ├── lsd-schema-v1.0.json           ← .lsd 文件 JSON Schema
│   ├── lsd-schema-v1.0.ts             ← .lsd TypeScript 类型
│   ├── lsd-schema-v1.md               ← Schema 版本演进策略
│   ├── semantic-type-schema.json       ← 4+1 图类型语义约束
│   └── database-ddl-v1.0.sql          ← 数据库 DDL（18 个表）
│
├── openapi/                           ← OpenAPI 3.0 规格
│   ├── openapi.yaml                   ← 主规格
│   └── openapi-components.yaml        ← 公共组件定义
│
├── docs/                              ← 21 份专项方案文档（见第七节）
├── backend/                           ← NestJS 后端（57 个 .ts 文件）
│   └── src/                           ← 18 个模块
├── editor-prototype/                  ← React 前端（56 .ts + 33 .tsx）
│   └── src/                           ← 核心引擎 + UI
├── pocs/                              ← 概念验证（3 个）
├── examples/                          ← 示例文件
├── docker-compose.yml                 ← 三件套（PG/Redis/MinIO）
├── Dockerfile / nginx.conf            ← 构建配置
├── deploy.sh / deploy.bat             ← 部署脚本
└── .env.example                       ← 环境变量模板

---

## 七、文档索引（全部 21 份专项方案）

所有专项方案文档位于 `docs/` 目录，按功能域分组：

### 7.1 建设规划与审计

| 文档 | 状态 | 说明 |
|------|------|------|
| `system-build-plan-v1.md` | ✅ 已定稿 | 12 里程碑建设路线图（取代旧 handover 中 Yjs/P1-P2 旧口径） |
| `system-feature-audit-v1.md` | ✅ 已定稿 | 158 项三级功能审计清单，含实现状态（✅/🟡/🔜/⏸️/❌） |
| `daily-meeting-2026-08-29.md` | ✅ 最新 | 每日晨会总结，含当前进度、遗留项和建议执行顺序 |

### 7.2 编辑器与 UI

| 文档 | 状态 | 说明 |
|------|------|------|
| `ui-layout-spec-v1.md` | ✅ 已定稿 | 编辑器界面布局定稿：三行工具栏/左侧栏 260px/右侧面板 220px/折叠展开 |
| `chart-drawing-standards-v2.md` | ✅ V2 | 4+1 图表绘制规范库（R/S/Q/M 系列规则），规范做进系统校验 |

### 7.3 后端与数据

| 文档 | 状态 | 说明 |
|------|------|------|
| `database-erd-v1.md` | 🔜 待开发 | 数据库 ER 设计（18 个核心实体，5 个域：用户/文档/协作/集成/系统） |
| `project-model-v1.md` | ✅ 已确认 | 项目层（Project Layer）设计，users→projects→documents 三层 |
| `search-implementation-v1.md` | 🔜 待开发 | 全文搜索方案（PostgreSQL tsvector + zhparser，两级搜索） |
| `api-versioning-policy-v1.md` | 🔜 待开发 | API 版本管理策略（语义化版本 + 3 个月迁移窗口） |

### 7.4 协作与版本

| 文档 | 状态 | 说明 |
|------|------|------|
| `collaboration-lock-v1.md` | ✅ 已确认 | 排他锁方案 v1.1（Redis TTL 15min，单图单编辑者，冲突合并/覆盖） |

### 7.5 AI 能力

| 文档 | 状态 | 说明 |
|------|------|------|
| `ai-token-management-v1.md` | 🔜 待开发 | AI Token 管理规范（BYOK + 透明用量 + 一键重置） |
| `ai-fallback-scheme-v1.md` | 🔜 待开发 | AI 降级方案（简化版，无本地模型兜底） |

### 7.6 Archify 能力参考

| 文档 | 状态 | 说明 |
|------|------|------|
| `archify-capability-inventory-v1.md` | ✅ 进行中 | Archify 全量能力清单（A-G 模块逐项决策取舍） |
| `archify-backlog-v1.md` | 🔜 待办 | Archify 能力补齐 Backlog v2（含视觉渲染规范 C 类） |

### 7.7 部署与运维

| 文档 | 状态 | 说明 |
|------|------|------|
| `deployment-v1.md` | ✅ 已就绪 | 部署手册（开发/生产环境，Docker Compose 一键启动） |
| `cicd-pipeline-v1.md` | 🔜 待开发 | CI/CD 流水线设计（GitHub Actions，分 main/feature 分支） |
| `monitoring-slo-v1.md` | 🔜 待开发 | 监控指标与告警阈值（Prometheus + Grafana + Alertmanager + Sentry） |
| `desktop-auto-update-v1.md` | 🔜 待开发 | 桌面客户端自动更新策略（electron-updater，三平台） |

### 7.8 安全与质量

| 文档 | 状态 | 说明 |
|------|------|------|
| `a11y-spec-v1.md` | 🔜 待开发 | 可访问性规范（键盘导航/屏幕阅读器/色盲支持） |
| `plugin-permission-model-v1.md` | 🔜 待开发 | 插件权限模型（最小权限 + 显式授权 + 运行时隔离） |
| `testing-strategy-v1.md` | 🔜 待开发 | 测试策略（三层架构：单元/集成/E2E，覆盖率 ≥80%） |

---

## 八、Schema 与 OpenAPI

### 8.1 Schema 文件

| 文件 | 用途 | 版本 |
|------|------|------|
| `schema/lsd-schema-v1.0.json` | .lsd 文件 JSON Schema 约束 | v1.0 |
| `schema/lsd-schema-v1.0.ts` | 运行时 TypeScript 类型定义 | v1.0 |
| `schema/lsd-schema-v1.md` | Schema 版本演进策略（MAJOR/MINOR兼容规则） | v1.0（已确认） |
| `schema/semantic-type-schema.json` | 4+1 图类型语义约束 Schema | v1.0 |
| `schema/database-ddl-v1.0.sql` | 数据库 DDL（18 个核心表） | v1.0 |

### 8.2 OpenAPI 规格

| 文件 | 说明 |
|------|------|
| `openapi/openapi.yaml` | 主规格文件 |
| `openapi/openapi-components.yaml` | 公共组件定义 |

### 8.3 .lsd 文件格式

```json
{
  "schemaVersion": "1.0",
  "meta": {
    "title": "...",
    "description": "...",
    "type": "flowchart",
    "createdAt": "...",
    "updatedAt": "..."
  },
  "pages": [
    {
      "id": "...",
      "title": "...",
      "nodes": [...],
      "edges": [...],
      "lanes": [...],
      "phases": [...]
    }
  ],
  "assets": []
}
```

---

## 九、后端服务层

### 9.1 技术栈

| 技术 | 版本 |
|------|------|
| NestJS | 11.x |
| Prisma | 7.x |
| PostgreSQL | 17 |
| Redis | 8 |
| MinIO | 最新 |
| JWT | Passport |
| Multer | 文件上传 |

### 9.2 后端模块清单

| 模块 | 功能 | 状态 |
|------|------|------|
| `auth/` | JWT 注册/登录/认证 | ✅ 已实现 |
| `documents/` | 文档 CRUD + 版本管理 | ✅ 已实现 |
| `user/` | 用户管理 | ✅ 已实现 |
| `lock/` | 排他锁（Redis SET NX） | ✅ 已实现 |
| `conflict/` | 冲突处理（合并/覆盖） | ✅ 已实现 |
| `export/` | 导出服务 | ✅ 已实现 |
| `import/` | 统一导入 | ✅ 已实现 |
| `import-visio/` | Visio .vsdx 解析 | ✅ 已实现 |
| `import-mermaid/` | Mermaid 解析 | ✅ 已实现 |
| `import-plantuml/` | PlantUML 解析 | ✅ 已实现 |
| `search/` | 全文搜索 | ✅ 已实现 |
| `share/` | 分享链接 | ✅ 已实现 |
| `upload/` | 文件上传（MinIO） | ✅ 已实现 |
| `permission/` | 权限管理 | 🟡 骨架 |
| `ai/` | AI 模块（BYOK + 多 Provider） | ✅ 已实现 |
| `seed/` | 种子数据 | ✅ 已实现 |
| `templates/` | 模板 | 🟡 骨架 |
| `health-check.service.ts` | 启动健康检查（JWT/AI_KEY 强度校验） | ✅ 已实现 |

### 9.3 API 端点前缀

全部 API 统一前缀：`/api/v1/*`（URI 版本策略，`VersioningType.URI`，prefix `v`，defaultVersion `1`）

---

## 十、前端编辑器原型

### 10.1 技术栈

| 技术 | 用途 |
|------|------|
| React 18 + TypeScript 5.6 | 框架 |
| Vite 5 | 构建工具 |
| React Flow / @xyflow/react | 流程图画布基础 |
| zrender 6.x | Canvas 大图模式渲染 |
| @dagrejs/dagre 3.x | DAG 布局算法 |
| elkjs 0.12 | 分层布局算法 |
| zustand 5.x | 状态管理 |
| react-router-dom 7.x | 路由 |
| fflate 0.8 | 压缩 |
| Vitest | 测试框架 |

### 10.2 核心组件清单

| 组件 | 文件 | 说明 |
|------|------|------|
| FlowchartEditor | `FlowchartEditor.tsx` | 编辑器核心（渲染/交互/命令/校验全集成） |
| Editor | `Editor.tsx` | 编辑器入口（含路由/锁轮询） |
| MenuBar | `components/MenuBar.tsx` | 三行工具栏 |
| Toolbar | `Toolbar.tsx` | 工具栏（旧版，部分被 MenuBar 替代） |
| PropertyPanel | `PropertyPanel.tsx` | 右侧属性面板 |
| ShapePanel | `ShapePanel.tsx` | 左侧形状库 |
| ValidationReportPanel | `components/ValidationReportPanel.tsx` | 校验结果面板（双Tab） |
| CanvasStage | `render/canvas/CanvasStage.tsx` | Canvas 大图渲染 |
| Ruler | `components/Ruler.tsx` | 标尺组件 |
| ReferenceLines | `components/ReferenceLines.tsx` | 参考线组件 |
| CanvasGrid | `components/CanvasGrid.tsx` | 画布网格 |
| CustomShapeImport | `components/CustomShapeImport.tsx` | 自定义形状导入 |
| ThemeSelector | 待确认 | 主题选择器 |
| LockManager | 待确认 | 锁管理 Hook |
| LockBanner | 待确认 | 锁状态提示条 |
| ConflictModal | 待确认 | 冲突弹窗 |
| PDFExportButton | 待确认 | PDF 导出按钮 |

### 10.3 核心模型文件

| 文件 | 说明 | 测试 |
|------|------|------|
| `model/types.ts` | 核心类型定义（Page/Node/Edge/Lane/Phase） | — |
| `model/validate.ts` | 文档模型校验 | — |
| `model/semantic-validator.ts` | 语义校验器（5 类图） | ✅ |
| `model/render-audit.ts` | 渲染自检器（8 种检测项） | ✅ 10 测试 |
| `model/layout-engine.ts` | 自动布局引擎（elkjs + dagre） | — |
| `model/legend.ts` | 图例自动生成 | ✅ 7 测试 |
| `render/geometry.ts` | 几何工具库（纯函数，零依赖） | ✅ |
| `render/text-measure.ts` | 文本适配方案C | ✅ |
| `render/swimlane-layout.ts` | 泳道布局 | — |
| `render/canvas/specs.ts` | Canvas 渲染规格 | ✅ |
| `render/canvas/specsToSVG.ts` | SVG 导出 | ✅ |
| `commands/history.ts` | 命令历史记录 | ✅ |
| `commands/batch-commands.ts` | 批量对齐/格式刷/分布 | ✅ |
| `commands/document-commands.ts` | 文档命令 | ✅ |
| `bridge/to-view.ts` | 文档模型 → 视图模型 | — |
| `bridge/from-view.ts` | 视图模型 → 文档模型 | — |

---

## 十一、POC 与示例

### 11.1 POC 目录

| POC | 路径 | 用途 | 状态 |
|-----|------|------|------|
| CRDT 测试 | `pocs/crdt-test/` | 实时协作测试 | ❌ 已弃用（改用排他锁） |
| 布局选型 | `pocs/layout-test/` | elkjs/dagre 对比 | ✅ 完成 |
| Visio 解析 | `pocs/visio-parse-poc/` | .vsdx 格式解析 | ✅ 完成 |

### 11.2 示例文件

| 文件 | 用途 |
|------|------|
| `examples/html-export-demo.html` | 交互式 HTML 导出参考实现 |
| `examples/test-flowchart.vsdx` | Visio 测试文件 |
| `examples/test-register.flowchart.json` | 测试注册 JSON |
| `examples/visio-import/` | Visio 导入示例（含 8 个 .lsd 文件） |

---

## 十二、部署与运维

### 12.1 环境要求

- Docker 24+ / Docker Compose v2.20+
- 服务器内存 ≥ 1GB（运行全套服务）
- Node.js 18+（本地开发）

### 12.2 基础设施（Docker Compose 三件套）

| 服务 | 镜像 | 端口 | 用途 |
|------|------|------|------|
| PostgreSQL | postgres:17-alpine | 5432 | 主数据库（用户/文档/版本） |
| Redis | redis:8-alpine | 6379 | 锁/会话/任务队列 |
| MinIO | minio/minio | 9000/9001 | 对象存储（文件上传） |

### 12.3 启动命令

```bash
# 开发环境（Windows）
deploy.bat dev

# 开发环境（Linux）
./deploy.sh dev

# 生产环境
./deploy.sh prod

# 手动启动三件套
docker compose -p logicstudio up -d

# 前端开发服务器
cd editor-prototype && npm run dev

# 后端开发服务器
cd backend && npm run start:dev
```

### 12.4 访问地址

| 服务 | 地址 |
|------|------|
| 前端 | http://localhost:5173 |
| 后端 API | http://localhost:3000/api/v1 |
| MinIO 控制台 | http://localhost:9001（logicstudio / logicstudio123） |

### 12.5 环境变量（.env.example）

| 变量 | 说明 | 必须 |
|------|------|------|
| `JWT_SECRET` | JWT 签名密钥 | ✅ |
| `AI_ENCRYPTION_KEY` | AI Token 加密密钥 | ✅ |
| `DATABASE_URL` | PostgreSQL 连接串 | ✅ |
| `FRONTEND_URL` | 前端地址（CORS） | 生产 |

---

## 十三、关键决策记录

### 13.1 全局决策（2026-08-26 拍板）

| 决策 | 结论 |
|------|------|
| 交付策略 | 全量一次性交付，不做 MVP 切片，9 大模块全做 |
| 协作模式 | 多人可编辑同一张图，但禁止同时编辑 → 排他锁 |
| 渲染引擎 | 继续自研（SVG 为主） |
| AI 路线 | 双路线都要（A 文档导入 + B 手绘辅助） |
| AI 模式 | BYOK：用户 setup 自己的 LLM Key |
| 多用户 | users 表增加 team/role 字段，单用户/组/角色分级共用一套模型 |
| 桌面端 | 重要（画图主要用电脑） |
| 插件系统 | MVP 仅预留接口不实现 |

### 13.2 图类型决策（4+1 收敛）

| 图类型 | 标准 | 状态 |
|--------|------|------|
| flowchart 流程图 | ISO 5807 + BPMN 2.0 | ✅ 采纳 |
| structure 结构图 | C4 + UML + ArchiMate | ✅ 采纳（原架构图更名） |
| sequence 时序图 | UML 2.x | ✅ 采纳 |
| stateMachine 状态机 | UML 2.x | ✅ 采纳（原生命周期图更名） |
| freeform 随手画 | 无约束 | ✅ 采纳 |

### 13.3 编辑器布局决策（2026-08-27 定稿 v1）

| 项目 | 结论 |
|------|------|
| 顶部工具栏 | 三行布局：文件/撤销/工具/插入 + 排列/格式/视图 + 校验（第三行固定） |
| 左侧栏 | 默认 260px，形状库/连线库切换，1+4+1 分类标签 |
| 右侧面板 | 默认 220px，状态行 + 节点属性 + 连线属性 + 空状态 |
| 折叠/展开 | 折叠后边缘保留独立展开按钮，左右拖拽手柄可调宽度 |

### 13.4 文本适配决策（2026-08-28 确认方案C）

- 拆行算法只写一份 wrapText，measure 可注入，默认 canvasMeasurer
- 画布与 SVG 导出两端共用同一套结果
- fitLabel 字号收缩 ≤5 次迭代
- LOD 分级：缩放 <0.5 时跳过拆行直接单行省略

### 13.5 几何库方案（2026-08-28 确认，待实施）

- 新建 `src/render/geometry.ts` 纯函数库
- 4 个能力块：原语（rect 相交/包含/碰撞检测）、折线/贝塞尔、正交点、避障布线

---

## 十四、全局规则与记忆

### 14.1 执行纪律

**铁律**：先列清单 → 解释每项 → 等明确说"可以"或"确认"后才动手执行。删除/修改操作绝对禁止在没有用户明确说"删"/"去掉"/"确认"/"可以"的情况下执行。即使用户说"可以不需要"给出了方向，也不等于确认动手。

### 14.2 自动化机制

| 自动化 | 触发时间 | 说明 |
|--------|---------|------|
| 晨会文档生成 | 09:00 每日 | 生成每日晨会总结 |
| 晚间进度更新 | 22:00 每日 | 更新项目进度 |

### 14.3 已确认的实施队列

| 项目 | 状态 | 说明 |
|------|------|------|
| 几何库方案 | 📋 待实施队列 | 与文本适配方案C一起攒批后实施 |
| 文本适配方案C | 📋 待实施队列 | 已确认，待统一实施 |
| M1 1.1.4 行业模板库 | 📋 待实施 | 方案A已定，纯数据工作 |

---

## 十五、待办队列与建议执行顺序

### 15.1 建议立即执行（P0 阻塞项）

```
第一步：P0-3 协作锁前端对接（阻塞上线，组件已齐，工作量小）
  → Editor.tsx 替换 setInterval → 接入 LockManager hook
  → 实现 acquire → heartbeat → release 完整生命周期
  → ConflictModal 回调对接 + 冲突回传提示完善
```

### 15.2 建议下一步执行（P1 体验核心）

```
第二步：P1 体验核心（低风险见效快）
  → 1.1.4 行业模板库（8~10 个模板种子数据）
  → ThemeSelector 主题预设接入编辑器 UI
  → 右键上下文菜单 + 全局快捷键完善
```

### 15.3 建议后续执行（P2 功能补齐）

```
第三步：P2 功能补齐
  → 自动布局正式集成（2.3.1 elkjs/dagre）
  → Viewer 深链（#focus= 等）
  → 版本管理面板（6.2）
```

### 15.4 完整遗留项优先级

| 优先级 | 遗留项 | 工作量 |
|--------|--------|--------|
| **P0** | 协作锁前端完整对接 | 小 |
| **P1** | 主题预设整合、右键菜单/快捷键、Viewer 深链、自动布局集成 | 中 |
| **P2** | 版本历史面板、AI 路线闭环、Mermaid/Visio 反向导出、无障碍/i18n | 大 |
| **P3** | CodeMirror 6 代码模式、语义护照、Word/PPT 导出、Excel 数据驱动 | 大 |

---

## 附录：关键文件速查

| 类别 | 文件 | 用途 |
|------|------|------|
| 功能清单 | `流程图软件功能列表_V3_20160825.md` | 158 项三级功能定稿 |
| 技术架构 | `流程图软件技术架构_V1_20160825.md` | V1.6 全系统架构方案 |
| 建设计划 | `GLOBAL_PLAN_M0_M12.md` | 路线图（V1.1，取代旧 handover） |
| 审计清单 | `docs/system-feature-audit-v1.md` | 158 项功能实现状态审计 |
| 每日晨会 | `docs/daily-meeting-2026-08-29.md` | 最新进度和遗留项 |
| 编辑器布局 | `docs/ui-layout-spec-v1.md` | 三行工具栏/左侧栏/右侧面板定稿 |
| 绘制规范 | `docs/chart-drawing-standards-v2.md` | 4+1 全图类规范规则 |
| 排他锁方案 | `docs/collaboration-lock-v1.md` | 协作锁详细设计 |
| 部署手册 | `docs/deployment-v1.md` | 开发/生产环境部署指南 |
| 更新日志 | `CHANGELOG.md` | 版本变更历史 |
| 旧版交接 | `handover_流程图软件_20260825.md` | 历史参考（已被 GLOBAL_PLAN 取代） |

---

*本文档由 Logic Studio 项目管理自动化生成，2026-08-29*