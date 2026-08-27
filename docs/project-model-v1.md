# 项目层（Project Layer）设计 v1.1

> 状态：**方案已确认（2026-08-26）**，待全局 UI 走查后进入实施
> 更新日期：2026-08-26
> 关联文档：database-ddl-v1.0.sql、database-erd-v1.md、流程图软件功能需求_V2

---

## 一、背景与决策记录

### 1.1 问题

当前数据模型为两层：`users → documents`。登录后新用户的引导是"新建文档 / 导入文档"。

但一个业务目标（如"订单流程改造"）天然对应多张不同类型的图（工作流 + 架构 + 时序…），文档平铺会迅速膨胀，且权限/协作缺少合适的粒度。需要引入一层"项目"。

### 1.2 已确认决策（产品负责人拍板）

| # | 决策 | 说明 |
|---|------|------|
| D1 | 概念命名为 **项目** | 用户是画图人群而非工程师，熟悉"项目"一词；不用"容器/空间"等偏宽泛的说法 |
| D2 | 项目 = **文档集合 + 协作共享单位** | 明确不背项目管理功能（无任务/里程碑/甘特/排期） |
| D3 | **允许独立文档** | 类比 WorkBuddy：独立对话 ↔ 项目内对话。图可以不属于任何项目 |
| D4 | 登录后空状态**三个主入口**：`新建项目` / `新建文档` / `导入文档` | 新建文档直接创建独立文档进编辑器，不先问归属 |
| D5 | 导入文档弹窗三选一 | `新建项目导入`（默认，自动以文件名/内容命名）/ `加入现有项目` / `作为独立文档` |
| D6 | 导航采用**侧栏工作台模式**，无独立"项目详情页" | 布局对齐 WorkBuddy / Codex / CodeBuddy 的"对话/项目"列表：左栏项目列表 + 右侧文档网格 |
| D7 | 项目展示**精简、纯文本**，不使用 emoji 图标 | 对齐 Codex 风格：名称 + 文档数 + 更新时间，无花哨装饰 |
| D8 | 项目数量 MVP **不设上限**；数量上限作为**用户分级权益之一**为远期规划 | 分级体系讨论时把"项目数上限、单项目文档数、单项目成员数"作为一组权益设计 |

### 1.3 与现有概念的关系

- **项目 ≠ 团队（teams）**：teams 是组织/协作团体，项目是"一个业务意图下的文档集合"。
- **项目 ≠ 文档类型**：项目不限定图类型，一个项目内可有流程图、架构图、时序图等任意类型。

---

## 二、概念模型

```
用户（users）
  │ 1:N
  ├──▶ 项目（projects）────────── 1:N ──▶ 文档（documents）   ← 项目文档
  │                                     │
  │ 1:N                                └─ project_id = NULL   ← 独立文档
  └──▶ 文档（documents，独立）
```

- **项目文档**：`documents.project_id` 指向项目。
- **独立文档**：`documents.project_id IS NULL`，直接挂在用户下（类比 WorkBuddy 独立对话）。

### 权限继承

- 项目级共享生效时，项目内文档**继承**项目权限。
- 文档级共享（现有 `document_shares`）继续保留，用于单独分享某张图。

---

## 三、数据模型变更（DDL 草案 v1.1）

### 3.1 新增 `projects` 表

精简字段，不设 emoji 图标（对齐 D7）：

```sql
-- 2.0 项目表
CREATE TABLE projects (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,                       -- 可选，默认空
    cover_color     VARCHAR(20),                -- 可选，默认主题色，不强制
    visibility      VARCHAR(20) NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'public', 'team')),
    is_deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE projects IS '项目（文档集合 + 协作共享单位）';

CREATE INDEX idx_projects_owner ON projects(owner_id) WHERE is_deleted = FALSE;
CREATE INDEX idx_projects_updated ON projects(updated_at DESC) WHERE is_deleted = FALSE;

-- 2.0b 项目共享表（项目级共享，仿 document_shares）
CREATE TABLE project_shares (
    id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id         UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    shared_by          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shared_to_user_id  UUID REFERENCES users(id) ON DELETE CASCADE,
    shared_to_team_id  UUID REFERENCES teams(id) ON DELETE CASCADE,
    permission         VARCHAR(20) NOT NULL DEFAULT 'view'
        CHECK (permission IN ('view', 'comment', 'edit')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(project_id, shared_to_user_id)
);

CREATE INDEX idx_project_shares_project ON project_shares(project_id);
CREATE INDEX idx_project_shares_shared_by ON project_shares(shared_by);
```

### 3.2 `documents` 表增加归属字段

```sql
ALTER TABLE documents ADD COLUMN project_id UUID REFERENCES projects(id) ON DELETE SET NULL;

CREATE INDEX idx_documents_project ON documents(project_id) WHERE is_deleted = FALSE;
```

- `ON DELETE SET NULL`：删除项目时默认**仅删除项目、文档转回独立文档**；是否连同文档删除由前端弹窗询问（已拍板 P1）。

### 3.3 触发器

- 为 `projects` 补 `trg_projects_updated_at`，与现有表一致。

### 3.4 用户分级预留（D8）

- **MVP 不建分级表、不设数量校验**，仅保证 `projects` 表结构可扩展。
- 远期：分级体系确定后新增 `user_tiers` / 权益表，把项目数量上限作为权益项，通过现有订阅/计费机制生效。

---

## 四、界面与引导流程 v1.1

### 4.1 导航结构（侧栏工作台，对齐 Codex / CodeBuddy / WorkBuddy）

```
/                 → 工作台（左侧项目栏 + 右侧文档网格）
/editor/:docId    → 编辑器
```

```
┌────────────┬────────────────────────────────┐
│  左侧项目栏 │  右侧文档网格                   │
│ ─────────  │                                │
│ ▶ 项目A   │   [当前项目/独立文档 的文档卡片]  │
│ ▶ 项目B   │                                │
│ ─────────  │  卡片：名称 / 图类型角标 /       │
│  独立文档  │        更新时间                 │
└────────────┴────────────────────────────────┘
```

- 左侧项目栏：项目列表 + 底部固定"独立文档"入口；对齐 Codex 对话列表的紧凑文本样式。
- 右侧：当前选中项（项目或独立文档）的文档网格。
- 项目级操作（改名 / 共享 / 删除 / 导入）收进项目栏的右键 / 省略号菜单，**不占独立页面层级**。
- 选中项目为空时，右侧给项目内空态：`新建文档` / `导入文档`。

### 4.2 新用户首次登录（空状态）

三个主入口并列：

```
项目栏空态
  │
  ├─ [新建项目]   → 输入名称 → 创建 → 选中新项目（右侧项目内空态）
  ├─ [新建文档]   → 直接创建独立文档，进编辑器（编辑器中可"移动到项目"）
  └─ [导入文档]   → 弹窗三选一：
  │                  ① 新建项目导入（默认，自动以文件名/内容命名项目）
  │                  ② 加入现有项目
  │                  ③ 作为独立文档
```

### 4.3 编辑器内

- 顶部面包屑：`项目名 / 文档名`；独立文档显示 `我的文档 / 文档名`。
- 编辑器中可执行"移动到项目"。

---

## 五、API 变更清单

### 5.1 新增 Projects 模块

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects` | 项目列表（含文档数、最近更新、共享状态） |
| POST | `/api/projects` | 新建项目 |
| GET | `/api/projects/:id` | 项目详情（含文档列表） |
| PATCH | `/api/projects/:id` | 改名 / 描述 |
| DELETE | `/api/projects/:id` | 删除项目（`?mode=keep_docs`（默认，文档转独立）\| `delete_docs`） |
| POST | `/api/projects/:id/import` | 导入文件到项目 |
| POST | `/api/projects/:id/shares` | 项目级共享 |

### 5.2 Documents 模块调整

| 变更 | 说明 |
|------|------|
| `POST /api/documents` | 请求体增加可选 `project_id`（缺省 = 独立文档） |
| `GET /api/documents` | 增加过滤参数：`?project_id=<uuid>`、`?scope=unfiled`（仅独立文档）；无参 = 全部 |
| `PATCH /api/documents/:id` | 支持修改 `project_id`（移动文档/移出项目） |
| 权限校验 | 写操作增加项目级权限判定 |

### 5.3 导入接口

- 现有导入流程升级：走"新建项目导入"时一次请求完成"建项目 + 挂文档"。

---

## 六、存量迁移策略（已拍板 P2）

| 策略 | 说明 |
|------|------|
| **存量文档保持独立** | `project_id` 默认 NULL，存量文档留在"独立文档"视图，用户按需自行建项目归组。零风险 |
| 自动归组 | MVP 不做，仅作为可选运营动作预留 |

---

## 七、影响面评估

| 模块 | 改动 |
|------|------|
| `schema/database-ddl-v1.0.sql` | 新增 projects、project_shares；documents 加列；索引；触发器 |
| `docs/database-erd-v1.md` | ER 图补 projects 实体与关系 |
| backend（documents 模块） | 字段扩展、过滤参数、权限校验 |
| backend（新增 projects 模块） | controller / service / repository / DTO |
| backend（导入模块） | 自动建项目逻辑 |
| `editor-prototype/src/App.tsx` | 路由改造为工作台 + 编辑器 |
| 前端页面 | 新增工作台（侧栏 + 文档网格）；改造 DocumentListPage 为网格组件；导入对话框升级 |
| `openapi/` | 同步接口定义 |

---

## 八、实施里程碑

| 里程碑 | 内容 | 前置条件 |
|--------|------|----------|
| M0 全局 UI 走查 | 跑起现有原型，过一遍登录/文档列表/编辑器现有样式，定整体风格基线 | 用户参与 |
| M1 数据与 API | DDL + projects 模块 + documents 归属字段与过滤 | M0 |
| M2 工作台导航 | 侧栏项目栏 + 右侧文档网格 + 独立文档视图 | M1 |
| M3 引导与导入 | 空状态三入口 + 导入弹窗三选一 + 自动建项目 | M2 |
| M4 迁移与收尾 | 存量保持独立；删除项目弹窗；文档移动；ERD 与 openapi 更新 | M3 |

---

## 九、决策汇总

### 已拍板

| 项 | 结论 |
|----|------|
| P1 删除项目 | 弹窗二选一（仅删项目、文档转独立 /连同文档删除），默认前者 |
| P2 存量迁移 | 全部保持独立文档，不自动归组 |
| P3 项目展示 | 精简纯文本（名称 + 文档数 + 更新时间），无 emoji 图标，对齐 Codex 风格 |
| P4 数量限制 | MVP 不设限，作为用户分级权益远期设计 |

### 待办

| 项 | 说明 |
|----|------|
| M0 全局 UI 走查 | 用户尚未见过整体 UI，实施前先跑起原型走查样式 |
| 用户分级体系 | 远期讨论，项目数量上限等作为分级权益 |

---

*本文档为项目层方案，已确认；实施顺序见里程碑，动代码前与用户再次确认改动清单。*
