# Logic Studio（思图） - 版本历史记录

## 项目概述
- **项目名称**: Logic Studio（思图）
- **创建时间**: 2026-08-25
- **当前版本**: v0.1.3
- **开发状态**: M0-M9 完成，UI Chrome 全量设计 Token 化

---

## 版本历史

### v0.1.3 - UI Chrome 设计 Token 化（2026-08-28）
**日期**: 2026-08-28
**状态**: ✅ 完成

#### UI 主题系统
- 全量设计 token（`--lsd-*` CSS 变量）定义于 `index.css`
- 编辑器核心 chrome 硬编码色值 → token：工具栏 / 属性面板 / 形状库 / 顶栏 / 状态栏 / 校验面板 / 格式刷
- 页面级 token 化：登录页 / 文档列表页 / 示例页
- 查看器 token 化：搜索面板 / 语义护照 / 查看器外壳
- 主题切换联动：浅色 / 深色及 4 套预设主题下 chrome 同步变色
- 共替换 120+ 处硬编码色值；保留用户内容默认色与导出固定底色

#### 验证
- TypeScript 编译：0 errors
- Build：成功

---

### v0.1.2 - M0-M2 完成（2026-08-27）
**日期**: 2026-08-27
**状态**: ✅ 完成

#### M0 工程基座
- pnpm monorepo 结构（frontend + backend + schema）
- Docker Compose 三件套（PostgreSQL / Redis / MinIO）
- CI/CD 流水线（GitHub Actions）
- 前端 lint + vitest 测试基座

#### M1 文档模型与编辑器内核
- `.lsd` 文档模型落地（Schema → 运行时类型 → 校验器）
- 命令模式 + Undo/Redo（CommandHistory）
- SVG 主渲染 + Canvas 大图模式（5000 节点目标）
- 智能连线（正交/直线/曲线）
- 批量操作（格式刷、对齐、分布）
- 4+1 形状体系（flowchart/structure/sequence/stateMachine/freeform）
- 属性编辑 + 主题系统（classic/signal-flow/blueprint/editorial）

#### M2 图类型语义与校验
- 语义校验器（5 类图逻辑校验）
- 自动布局引擎（elkjs + dagre）
- 渲染自检（溢出/碰撞/对比度检测）
- 批量操作命令（对齐/格式刷/分布）
- 校验报告面板（ValidationReportPanel）
- 子流程折叠/展开交互
- 跨页引用导航（虚线边 + 跳转箭头）
- 多页文档支持

#### 测试与验证
- TypeScript 编译：0 errors
- 单元测试：66 passed（9 test files）
- Build：成功，产物 < 2.1 MB

#### 变更
- 文件扩展名：`.flowchart` → `.lsd`
- 图类型 4+1 分类确认
- Schema 文件重命名：`flowchart-schema-*` → `lsd-schema-*`
- 文档模型接口：`FlowchartDocument` → `LsdDocument`

---

### v0.1.1 - 产品改名 Logic Studio（思图）
**日期**: 2026-08-26
**状态**: ✅ 完成

#### 变更
- 产品名 `FlowChart Studio` → `Logic Studio`（中文名：思图）
- 文件格式 `.flowchart` → `.lsd`
- Schema 文件重命名：`flowchart-schema-v1.0.ts/json/md` → `lsd-schema-v1.0.ts/json/md`
- 文档模型接口 `FlowchartDocument` → `LsdDocument`
- 图类型 4+1 分类确认：流程图 / 结构图 / 时序图 / 状态机 / 随手画（`flowchart` 图类型保留）

### v0.1.0 - 初始设计与原型验证
**日期**: 2026-08-25
**状态**: ✅ 完成

#### 交付物

| 模块 | 文件/目录 | 描述 |
|------|----------|------|
| 需求文档 | `流程图软件功能需求.md` | V2 版完整功能需求规格 |
| 对比分析 | `流程图软件对比分析.md` | 同类产品功能对比分析 |
| 技术架构 | `流程图软件技术架构_V1_20160825.md` | V1 技术架构设计 |
| 审核报告 | `文档审核报告_V3.2_20160825.md` | V3.2 需求文档审核报告 |
| Handover | `handover_流程图软件_20260825.md` | V1.1 交接文档 |

#### Schema 层 (P0)

| 文件 | 描述 |
|------|------|
| `schema/lsd-schema-v1.0.json` | JSON Schema 完整定义（33种节点类型） |
| `schema/lsd-schema-v1.0.ts` | TypeScript 类型定义 + 守卫函数 |
| `schema/lsd-schema-v1.md` | Schema 设计说明文档 |
| `schema/database-ddl-v1.0.sql` | PostgreSQL 数据库 DDL（20+ 张表） |

#### API 层 (P1)

| 文件 | 描述 |
|------|------|
| `openapi/openapi.yaml` | OpenAPI 3.0 规范（9大模块） |
| `openapi/openapi-components.yaml` | Schema 组件定义（40+ 类型） |

#### 前端原型 (P1)

| 目录/文件 | 描述 |
|----------|------|
| `editor-prototype/` | React Flow + Vite 编辑器最小 Demo |
| `editor-prototype/src/App.tsx` | 主应用组件 |
| `editor-prototype/src/components/` | 侧边栏、属性面板、导航控件 |
| `editor-prototype/src/types.ts` | 类型定义 |
| `editor-prototype/src/data/nodes.ts` | 节点库数据 |

**原型功能**:
- ✅ 画布渲染（React Flow）
- ✅ 左侧形状库（12种形状）
- ✅ 节点拖拽、选中、删除
- ✅ 连线交互
- ✅ 右侧属性面板
- ✅ 撤销/重做
- ✅ 导出 .flowchart JSON
- ✅ 迷你地图 + 缩放

#### PoC 验证 (P2)

| 文件 | 描述 | 结果 |
|------|------|------|
| `pocs/crdt-test/crdt-test.ts` | Yjs 协作性能测试 | 5000节点平均延迟 < 5ms |
| `pocs/layout-test/layout-test.ts` | elkjs vs dagre 布局对比 | elkjs 更适合复杂图 |
| `pocs/visio-parse-poc/visio-parse-poc.ts` | Visio .vsdx 解析逻辑 | OPC+XML 解析可行 |

#### 交互式演示 (P2)

| 文件 | 描述 |
|------|------|
| `examples/html-export-demo.html` | 单文件自包含 HTML 流程图 |
| `examples/readme_html_export.md` | HTML 导出使用说明 |

---

## 技术栈确认

### 前端
- **框架**: React 18 + TypeScript
- **图形引擎**: React Flow v1.37+
- **构建工具**: Vite 5.x
- **样式**: Tailwind CSS

### 后端
- **运行时**: Node.js 20 LTS
- **框架**: NestJS 10
- **数据库**: PostgreSQL 16
- **ORM**: Prisma 5
- **实时通信**: Socket.IO + Yjs

### 部署
- **容器**: Docker + Docker Compose
- **目标平台**: 阿里云 / 腾讯云

---

## 下一步计划

### 工程实现阶段

| 阶段 | 内容 | 预计工期 |
|------|------|----------|
| Step 1 | 后端服务骨架 | 1周 |
| Step 2 | 编辑器内核集成 | 2周 |
| Step 3 | 协作服务 | 2周 |
| Step 4 | AI 服务 | 1周 |

---

## Git 配置要求

**待安装**:
```bash
# Windows 安装 Git
# 方式1: 官方安装程序
# https://git-scm.com/download/win

# 方式2: Chocolatey
choco install git -y

# 安装后配置
git config --global user.name "Dtinsure"
git config --global user.email "dtinsure@example.com"
```

---

*此文件由 AI 助手自动生成，用于追踪项目版本历史*
*最后更新: 2026-08-25*
