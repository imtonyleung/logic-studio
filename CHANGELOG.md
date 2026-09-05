# Logic Studio（思图） - 版本历史记录

## 项目概述
- **项目名称**: Logic Studio（思图）
- **创建时间**: 2026-08-25
- **当前版本**: v0.1.17
- **开发状态**: M0-M9 全部完成（09-02）；P1-P3 质量体系落地（09-03）；M10 ⏸️暂缓；M11 PWA 子项已落地；M12 🟡 部分；09-05 全量验证：前端 230 tests + 后端 27 tests 全绿

---

## 版本历史

### v0.1.17 P1-P3 质量体系落地 + 全量入库（2026-09-05）
**日期**: 2026-09-05
**状态**: ✅ 完成

#### P1-P3 出图质量体系（09-03，参考 fireworks 方法论）
- **P1 几何 lint**：`render/geometry-lint.ts` + `render/geometry.ts` —— 以 specs 真实绘制几何做确定性质量闸（node-collision 含 zone 容器豁免 / edge-node-intersect / edge-crossing），已接线画布自检（FlowchartEditor）与 AI 出图门（AiModal）
- **P2-① 生成前契约（fail-closed）**：`backend/src/ai/ai-contract.ts` —— Route A/B 在调 LLM 前校验输入事实，缺关键事实（文档空/过短/无流程信号、指令空/无操作动词）→ 拒绝生成并返回补信息清单，不烧 token（纯函数 + 10 例单测）
- **P2-② 三层质量闸 + 有界修正**：`AiModal.tsx` Quality Gate 自动跑 结构 + 语义 + 几何 三层校验；「修复质量问题」携 issue 清单走后端 `refine` 端点 ≤2 轮有界重生成，仍不过则降级交付并将诚实声明写入 `meta.aiQuality`（validation/visualReview/attempts）
- **P3 质量回归基线**：examples/netsec 两个 .lsd 0-error 硬契约 + 几何指标快照基线（`geometry-lint.test.ts`），防渲染/校验器改动悄悄劣化示例
- **构图级审计**：`model/render-audit.ts`（449 行）文本溢出/低对比度/最小字号/可点击面积/越界检测并入 ValidationReportPanel

#### M5-M8 收尾与全量入库（09-05）
- M5 权限（roles decorator/guard）、M6 协作（backend/realtime gateway + prisma 003 + database-schema-v1.1）等收尾代码一并入库
- commit `dd78d74`：81 files / +11380；`.gitignore` 补 .workbuddy/.codebuddy/vitest 临时产物/dist_check

#### 验证
- 前端：tsc 0 errors；vitest 230 passed（23 files，含 geometry-lint 8 例）
- 后端：jest 27 passed（5 suites，含 ai-contract 10 例）

---

### v0.1.16 - M7/M8/M9 完成 + PWA 落地（2026-09-02）
**日期**: 2026-09-02
**状态**: ✅ 完成

#### M7 导出与交付（全格式）
- PNG/SVG/PDF/LSD/Word/PPT/Visio/HTML 全格式客户端导出（ExportModal）

#### M8 导入与格式兼容
- Visio / Mermaid / PlantUML / LSD / JSON 多源导入（ImportModal 三源切换）

#### M9 AI 能力（BYOK 双路线）
- BYOK 多 Provider + Token 明文存储（对齐观澜阁范式）
- Route A（文档→图）/ Route B（指令改图）/ Audit / Chat 完整实现

#### M11 PWA 子项落地
- manifest + ServiceWorker + icons + offline page + beforeinstallprompt 手动安装按钮

#### 审计与文档
- M0-M11 全量审计报告 v1.0（0680d31）、M0_M6/M7_UI 审计报告

#### 验证
- 前端 vitest 全绿（209+，随 M8/M9 用例增长）
- 提交：ffe62ae / 6c0ddb1 / b681eb4 / edee8a2 / 396d9a0 / 0680d31

---

### v0.1.15 - M6 协作与版本完整完成（2026-08-31）
**日期**: 2026-08-31
**状态**: ✅ 完成

#### M6 剩余项全部落地
- **6.2.1 版本历史面板**：VersionHistoryPanel 侧栏（版本列表：版本号/时间/大小/操作人/标签；刷新）
- **6.2.2 Delta 对比三视图**：`utils/delta.ts` computeDelta（节点/边增删改 + 变更汇总），版本项「对比上一版」入口
- **6.2.3 回滚恢复**：确认弹窗 → 后端新建回滚版本（保留历史）→ 前端重载文档
- **6.2.4 版本命名与标签**：`document_contents` 新增 label/tags 列（migration 003）+ PATCH `/versions/:version/meta` API + 行内编辑
- **6.2.5 操作审计日志**：`audit_logs` 表 + save/rollback/version-meta 记录 + 面板审计 Tab
- **6.3.1 WebSocket 实时锁推送**：RealtimeGateway（原生 ws 适配器，JWT 鉴权，房间 Map 管理）+ LockController acquire/release 广播 + 前端 useRealtimeLock（自动降级轮询）+ LockManager refreshSignal
- **关键修复**：`document.service.update()` 由 UPDATE 原地更新改为 INSERT 新版本行 + etag 去重（版本历史真实累积）
- **模块修正**：LockController 原本未注册到任何 Module（锁 API 实际不可用），已注册到 LockModule + 双向 forwardRef 解循环依赖

#### 验证
- 后端：nest build 通过；jest 15 tests 通过
- 前端：tsc 0 errors；vitest 209 tests 通过（commands/model/code/render）

---

### v0.1.14 - M4 查看器交互完整完成（2026-08-31）
**日期**: 2026-08-31
**状态**: ✅ 完成

#### M4 状态修正与完成确认
- **修正**：M4_COMPLETION_STATUS.md 显示 M4 已完成（08-27），但 GLOBAL_PLAN 仍标记为 🔜待开发
- **更新**：全局里程碑总表中 M4 状态 🔜待开发 → ✅完成（08-31）
- **三级功能全部标记**：
  - 4.1.1~4.1.5 交互能力 ✅（平移缩放/搜索/BFS深链/无障碍ARIA）
  - 4.2.1/4.2.4/4.2.5 语义面板 ✅（语义聚焦/护照/图例）
  - 4.3.1 演示章节化 ✅（StoryChapter三章自动生成）
  - 4.3.3 复制PNG ⏸️ 暂缓（非P0）
  - 4.4.1 i18n ✅（UI文案均为中文）
- **核心实现**：
  - CanvasStage forwardRef + focusNode 方法（zrender zoomTo驱动）
  - ViewerPage hashchange 监听 + deepLink 视口驱动
  - SemanticPassport 三标签页（info/reach/paths）
  - legend.ts buildLegend() 自动图例生成
  - generateDefaultStory() 三章自动分章（起点/处理/终点）

#### 验证
- TypeScript：0 errors
- Vitest：209 passed（21 files）

---


### v0.1.14 - M4 查看器交互完整完成（2026-08-31）
**日期**: 2026-08-31
**状态**: ✅ 完成

#### M4 状态修正与完成确认
- **修正**：M4_COMPLETION_STATUS.md 显示 M4 已完成（08-27），但 GLOBAL_PLAN 仍标记为 🔜待开发
- **更新**：全局里程碑总表中 M4 状态 🔜待开发 → ✅完成（08-31）
- **三级功能全部标记**：
  - 4.1.1~4.1.5 交互能力 ✅（平移缩放/搜索/BFS深链/无障碍ARIA）
  - 4.2.1/4.2.4/4.2.5 语义面板 ✅（语义聚焦/护照/图例）
  - 4.3.1 演示章节化 ✅（StoryChapter三章自动生成）
  - 4.3.3 复制PNG ⏸️ 暂缓（非P0）
  - 4.4.1 i18n ✅（UI文案均为中文）
- **核心实现**：
  - CanvasStage forwardRef + focusNode 方法（zrender zoomTo驱动）
  - ViewerPage hashchange 监听 + deepLink 视口驱动
  - SemanticPassport 三标签页（info/reach/paths）
  - legend.ts buildLegend() 自动图例生成
  - generateDefaultStory() 三章自动分章（起点/处理/终点）

#### 验证
- TypeScript：0 errors
- Vitest：209 passed（21 files）

---


### v0.1.12 - M3 双模式编辑完整完成（2026-08-30）
**日期**: 2026-08-30
**状态**: ✅ 完成

#### 状态修正 + 3.3.3 冲突检测 UI
- **发现并修正**：M3 四项（3.1.2/3.1.3/3.1.4/3.1.5）代码早已实现，但 GLOBAL_PLAN 状态标记错误（🟡/🔜），现已全部更正为 ✅
- **3.3.3 冲突检测 UI**：FlowchartEditor readOnly 时原来只显示 `🔒 只读模式` 文字覆盖，现在接入 `LockBanner` 组件，显示锁持有者用户名 + TTL 倒计时
- `FlowchartEditor` 新增 `lockInfo` prop（来自 Editor.tsx useLockManager）
- `Editor.tsx` 传递 `lockInfo={lockInfo}` 给 FlowchartEditor

#### 验证
- TypeScript：0 errors
- Vitest：209 passed（21 files）
- Build：成功

---

### v0.1.11 - M3 双模式编辑主线完成（2026-08-30）
**日期**: 2026-08-30
**状态**: ✅ 完成

#### 3.2.3 Mermaid/PlantUML 支持（M3-1 ~ M3-3）
- 新增 `src/code/plantuml-converter.ts`：lsd ↔ PlantUML activity 图双向转换（@startuml 包裹、partition 分区映射 Group、`:label as alias;` 节点、连线箭头/虚线/粗线、中文节点引用、start/stop 关键字 → terminator）
- 新增 `src/code/registry.ts`：代码语言注册表 `CodeConverterRegistry` —— 统一 `toCode/fromCode/detect` 接口，内置注册 mermaid + plantuml，支持语言探测与自定义扩展
- 测试：mermaid-converter 21 + plantuml-converter 15 + registry 12 = 48 用例

#### 3.2.1 CodeMirror 6 集成 + 3.3.1 切换按钮（M3-4）
- 依赖（已批准安装）：@codemirror/state·view·language·commands·search + @codemirror/lang-markdown（6 包）
- 新增 `src/code/languages.ts`：StreamLanguage 轻量高亮（Mermaid / PlantUML 注释/关键字/字符串/连线操作符/形状括号）
- 新增 `src/components/CodePanel.tsx`：代码编辑面板（语言切换、扩展名提示、从画布刷新、应用到画布、错误/成功提示条）
- `FlowchartEditor` 接入：MenuBar「☰ 代码模式」开关（3.3.1 ✅），面板位于画布下方；代码 → 画布整体替换文档

#### 验证
- TypeScript 编译：0 errors
- Vitest：209 passed（21 files）
- Build：vite build 成功（373 modules；dist 清空失败为环境 safe-delete shim 问题，非代码问题）

---

### v0.1.10 - M3-1 Mermaid 双向转换器（2026-08-30）
**日期**: 2026-08-30
**状态**: ✅ 完成

#### 3.2.3 Mermaid 支持（M3-1）
- 新增 `src/code/mermaid-converter.ts` 纯函数库（零新依赖）：
  - **to 方向** `lsdToMermaid`：LsdDocument → Mermaid flowchart 文本（TD/TB/BT/LR/RL 方向可配），节点形状映射（terminator→圆角、diamond→菱形、circle→双圆、cylinder/database→圆柱、hexagon/cloud→六边形），subgraph 分组导出，边标签（`-- "标签" -->`）、虚线（`-.->`）/粗线（`==>`）映射，跨页子流程节点降级为普通节点
  - **from 方向** `mermaidToLsd`：Mermaid flowchart 语法子集 → LsdDocument（节点形状推断、连线含管道式/中缀式标签、subgraph → Page.groups、id 幂等前缀、简易自上而下布局），不支持的图类型（sequenceDiagram 等）返回结构化错误
- 新增 `src/code/mermaid-converter.test.ts`（21 用例）：工具函数（转义/id 映射/形状推断/连线解析）+ to/from 双向 + 往返保真 + 错误路径
- 子流程/跨页降级策略：predefinedProcess 保留 label 与紫边样式

#### 验证
- TypeScript 编译：0 errors
- Vitest：181 passed（19 files，含新增 21 用例）
- 端到端验证：lsd → mermaid → lsd 往返保持节点/边数一致，label 完整保留

---

### v0.1.9 - M2 收尾（工具栏/导出/快捷键，2026-08-29）
**日期**: 2026-08-29
**状态**: ✅ 完成

#### 2.3/2.4 收尾
- 工具栏第二行：排列组（6 对齐 + 2 等距分布）+ 格式刷 + 视图组（图例开关）
- 键盘快捷键：Ctrl+Z 撤销 / Ctrl+Shift+Z、Ctrl+Y 重做 / Delete 批量删除
- LSD（完整项目）导出修复：history.getAllPages() 构建含全部页面的 .lsd

#### 验证
- TS 0 errors / 161 tests 17 files 全绿

---

### v0.1.5 - 图例自动生成（2026-08-29）
**日期**: 2026-08-29
**状态**: ✅ 完成

#### 1.3.5 图例说明牌
- 新增 `src/render/legend.ts` 纯函数库：从图的实际数据提取「用到的节点类型 + 连线线型」生成图例条目
- 节点按类型去重并取实际填充色，连线按「线型 + 颜色」去重；纯现场生成，图一变下次生成即更新
- CanvasStage 画布右下角渲染图例说明牌（silent 不参与命中/拖拽），跟随主题 Token 配色
- 工具栏「图例：开/关」开关切换显示（FlowchartEditor 状态接线，默认开启）
- 新增 `legend.test.ts` 单元测试（7 用例）

#### 验证
- TypeScript 编译：0 errors
- Vitest：125 passed（含新增 legend 测试）
- Build：成功

---

### v0.1.4 - M1 编辑器内核增强（2026-08-28）
**日期**: 2026-08-28
**状态**: ✅ 完成

#### 1.2.2 智能对齐
- 节点拖拽移动接入命令历史（undo/redo），拖拽热路径 RAF 节流 + 局部 zrender 元素更新
- 网格/节点边缘/中心智能吸附（阈值 6px），实时吸附提示线
- 属性面板多选区等距分布按钮（水平/垂直，接 DistributeCommand）

#### 1.2.3 智能连线
- 4 端口锚点系统（上/下/左/右），hover/选中显示端口圆点
- 连线渲染升级：折线（正交自动布线）/直线/贝塞尔，6 种箭头（实心三角/三角线/空心/圆/矩形/菱形）+ 流动动画
- 端口拖出虚线预览创建连线（进命令历史）
- 属性面板连线属性区：线型/箭头/动画/颜色切换

#### 1.3.1 泳道绘制
- 数据模型：flowchart 顶层 `lanes[]`/`phases[]`，节点 `lane` 必填 + `col` 可选布局建议（0..5）
- 渲染：泳道头 30px（序号前缀/EX 变体）、宽高自适应、phase 顶部带/group 内框、拖拽限界
- 校验（并入系统校验按钮）：error = 越界/撞头/间距<8px/phase 重叠/group 空；warning = col 偏差>30px
- 交互：拖入自动归属 lane + 拖拽钳制在泳道内容区

#### 1.1.3 自定义形状
- 几何形状定义器 + 动态符号注册表（`registerSymbolDef`，内置回退 rect）
- SVG 上传/粘贴解析为 path（viewBox 归一化 0~100，画布 `zrender.Path` 物化，SVG 导出 `<path d>`）
- 编辑器浮动「＋ 形状」入口：粘贴 SVG / 上传 .svg → 注册并添加节点（进命令历史）
- 校验兼容：注册表类型视为已知，不再误报 unknown

#### 验证
- TypeScript 编译：0 errors
- Vitest：118 passed（含新增 snap/specs-edge/swimlane-layout/semantic-validator-swimlane/custom-shapes 测试）
- Build：成功

---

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
*最后更新: 2026-09-05*
