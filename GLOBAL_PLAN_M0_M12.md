# Logic Studio（思图）全局规划与进度追踪

> **文档定位**：本文件是项目唯一权威的全局规划来源，每日早晚各自动更新一次。
> - 🌅 **早会自动化**（每天 09:00）：展示完整规划表 + 当日可介入任务
> - 🌙 **晚会自动化**（每天 22:00）：根据今日实际工作更新各里程碑状态
>
> **更新日期**：2026-09-05
> **开发状态**：M0~M9 主线完成（09-02）；P1-P3 质量体系落地（09-03）；P0 已清零；M10 ⏸️暂缓；M11 PWA 子项已落地（09-02）；09-05 全量验证：前端 230 tests + 后端 27 tests 全绿，dd78d74 全量入库
> **版本**：v0.1.17

---

## 📊 全局里程碑总览

```
M0 工程基座
│
├─────────────── 前端主线 ───────────────┐
│ M1 文档模型与编辑器内核（地基）          │
│   ↓                                    │
│ M2 图类型语义与校验                      │
│   ↓                                    │
│ M3 双模式编辑                            │
│   ↓                                    │
│ M4 查看器交互（Viewer）                  │
│   ↓                                    │
│ M7 导出与交付                            │
│   ↓                                    │
│ M8 导入与格式兼容                        │
│   ↓                                    │
│ M9 AI 能力（BYOK 双路线）                │
│                                        │
├─────────────── 后端主线（与前端并行）────┤
│ M5 后端服务层（SaaS 基座）               │
│   ↓               ……                    │
│ M6 协作与版本                            │
│                                        │
├─────────────── 收尾 ───────────────────┤
│ M10 安全与隐私（横切，随主线渐进实施）    │
│ M11 部署形态（Web/桌面/移动/私有化）      │
│ M12 打磨与发布                          │
└────────────────────────────────────────┘
```

---

## 一、里程碑状态总表（一级：里程碑）

| # | 里程碑 | 状态 | 完成日期 | 依赖 | 关键产出 | 可介入？ |
|---|--------|------|----------|------|----------|----------|
| **M0** | 工程基座 | ✅ 完成 | 08-27 | 无 | Monorepo + Docker 三件套 + CI + 测试基座 | - |
| **M1** | 编辑器内核 | ✅ 完成 | 08-29 | M0 | 画布+节点+连线+拖拽+撤销重做+批量操作+智能连线/智能对齐/泳道/文本适配/几何库/图例/布局报告/属性编辑/主题预设/视觉分层/样式检查/样式全局更新 ✅；行业模板库(10个模板) ✅ | - |
| **M2** | 语义与校验 | ✅ 完成 | 08-29 | M1 | 5类图校验 + render-audit 通过；自动布局 2.3.1/2.3.3/2.3.4 ✅（2.3.2 明确不做）；2.4 模块化管控 ✅ 全部落地（08-29） | - |
| **M3** | 双模式编辑 | ✅ 完成 | 08-30 | M1, M2 | Mermaid/PlantUML 双向转换 ✅ + 注册表 ✅ + CodeMirror 6 代码面板 ✅ + 自动双向同步 ✅ + 分屏模式 ✅ + 属性面板预览 ✅ + 右键菜单 ✅ + F3 渲染自检 ✅ + 冲突检测 UI ✅（LockBanner 接入 FlowchartEditor） | - |
| **M4** | 查看器交互 | ✅ 完成 | 08-31 | M1, M2 | 平移缩放+搜索+BFS+最短路径✅ + 稳定深链✅（hashchange+focusNode）+ 语义护照✅ + 雷达总览✅ + 搜索面板✅ + 演示章节化✅ + 无障碍ARIA✅ + 图例✅ | 否 |
| **M5** | 后端服务层 | ✅ 完成 | 08-27 | M0 | Auth/文档 CRUD + MinIO + 全文搜索 ✅；权限管理（团队/角色）✅；模板服务 ✅；健康检查 ✅ | 否 |
| **M6** | 协作与版本 | ✅ 完成 | 08-31 | M1, M5 | Redis排他锁✅ + 前端 LockManager 完整接入✅ + 冲突处理（merge/覆盖）✅ + 版本历史面板+回滚✅ + 版本命名标签✅ + Delta 三视图对比✅ + 操作审计日志✅ + WebSocket 实时锁推送✅ | 否（CRDT/OT 已定案弃用，改排他锁路线） |
| **M7** | 导出与交付 | ✅ 完成 | 09-02 | M1, M2, M4 | PNG/SVG/PDF/LSD/Word/PPT/Visio/HTML 全格式导出（前端客户端方案） | 否 |
| **M8** | 导入与格式 | ✅ 完成 | 09-02 | M1, M2 | Visio/Mermaid/PlantUML/LSD/JSON 多源导入（ImportModal 三源切换） | 否 |
| **M9** | AI 能力 | ✅ 完成 | 09-02 | M1, M2, M5 | BYOK + 多Provider ✅；Token 明文存储 ✅（对齐观澜阁）；Route A/B/Audit/Chat 完整实现；**P1-P3 出图质量体系 ✅（09-03，几何 lint + ai-contract + 三层闸/refine）** | 否 |
| **M10** | 安全与隐私 | ⏸️ 暂缓 | — | M5 | 双模式加密 + SSO + 数据驻留 | 否 |
| **M11** | 部署形态 | ⏸️ 暂缓 | 09-02* | M1~M10 | PWA 子项 ✅（09-02：manifest/SW/离线/安装按钮）；Electron + 私有化包 未排期 | 否 |
| **M12** | 打磨与发布 | 🟡 部分 | 08-27 | 全部 | UI Token化（已完成）+ 快捷键/新手引导/性能/可观测 | 否 |

### 里程碑状态图例

- ✅ 完成：核心功能已交付并测试通过
- 🟡 骨架/部分：核心架构已搭好，部分功能待补齐
- 🔜 待开发：计划中，依赖前置里程碑完成
- ⏸️ 暂缓：已决策暂不开发或延后

---

## 二、详细功能分解（二级：功能模块 → 三级：具体功能点）

### M1 编辑器内核（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 1.1 图形体系 | 1.1.1 基础流程符号库 | ✅ | 开始/结束/过程/判断/输入输出/注释/数据库 |
|  | 1.1.2 4+1 图类型符号库 | ✅ | flowchart/structure/sequence/stateMachine/freeform |
|  | 1.1.3 自定义形状 | ✅ | 方案A+B：registerSymbolDef 动态注册表 + SVG 上传/粘贴解析为 path（CustomShapeImport 已接入） |
|  | 1.1.4 行业模板库 | ✅ | 10 个模板种子数据（登录流程/订单处理/请假审批/组织结构/系统架构/API时序/注册时序/订单状态机/文档审批状态机/产品路线图），覆盖 4+1 图类型 |
| 1.2 画布编辑 | 1.2.1 拖拽创建 | ✅ | 从工具栏拖拽图形到画布 |
|  | 1.2.2 智能对齐 | ✅ | 节点拖拽移动进 history + 网格/边缘/吸附(~6px) + 吸附提示线高亮 + 批量等距分布按钮（snap.ts + DistributeCommand，测试通过） |
|  | 1.2.3 智能连线 | ✅ | 4 端口锚点(hover/选中圆点) + 折线/贝塞尔/6 种箭头/流动动画 + 正交自动布线(route-edge) + 端口拖线创建 + 连线样式切换（routing.ts，测试通过） |
|  | 1.2.4 批量操作 | ✅ | 框选/多选/批量改样式/格式刷 |
|  | 1.2.5 无限画布 | ✅ | 缩放平移/标尺参考线 |
|  | 1.2.6 撤销/重做 | ✅ | 无限步数历史/时间轴回放 |
| 1.3 渲染规范 | 1.3.1 泳道绘制规范 | ✅ | lanes/phases/groups 数据模型 + 泳道头/宽高自适应/phase 带/group 框 + 校验并入系统校验 + 拖入自动归属与拖拽限界（swimlane-layout.ts，测试通过） |
|  | 1.3.2 4+1 图表绘制规范库 | ✅ | R1-R12/S1-S10/Q1-Q11/M1-M11 |
|  | 1.3.3 文本适配 | ✅ | label 自动换行/收缩/省略号（方案C，measure 注入+lines[]+LOD+tspan） |
|  | 1.3.4 几何库 | ✅ | 折线/贝塞尔/矩形相交/正交点/避障布线（收编 layout-engine/render-audit） |
|  | 1.3.5 图例自动生成 | ✅ | 按节点类型/关系线型生成图例（legend.ts/legend.test.ts） |
|  | 1.3.6 布局报告 | ✅ | 间距≥8px/对齐/偏移/溢出校验 |
|  | 1.3.7 桌面可读性 | ✅ | 最小字号/可点击面积/对比度检查（render-audit.ts 实现） |
|  | 1.3.8 工程画像 | ⏸️ | 暂缓 |
| 1.4 样式控制 | 1.4.1 属性编辑 | ✅ | 填充/边框/文字对齐/字号/字重/删除按钮（PropertyPanel.tsx 已实现） |
|  | 1.4.2 内置主题预设 | ✅ | classic/signal-flow/blueprint/editorial + 明暗双主题 |
|  | 1.4.3 视觉分层 | ✅ | specs 层 opacity/fillOpacity 字段+渲染管线透传（specs.ts） |
|  | 1.4.4 全局样式更新 | ✅ | FormatBrushCommand 格式刷/批量对齐/分布（batch-commands.ts） |
|  | 1.4.5 样式检查 | ✅ | 并入 render-audit 渲染自检流水线（对比度/溢出检测） |

### M2 图类型语义与校验（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 2.1 4+1 图类型 | 2.1.1 flowchart 流程图 | ✅ | 泳道+分组+阶段 |
|  | 2.1.2 structure 结构图 | ✅ | 组件拓扑+网格布局+扇入扇出 |
|  | 2.1.3 sequence 时序图 | ✅ | 参与者+激活条+组合帧 |
|  | 2.1.4 stateMachine 状态机 | ✅ | 状态+迁移+并发/复合状态 |
|  | 2.1.5 freeform 随手画 | ✅ | 无约束自由画布 |
| 2.2 语义约束 | 2.2.1 JSON Schema 契约 | ✅ | 5图各一份约束定义 |
|  | 2.2.2 逻辑校验 | ✅ | 流程断点/死循环/缺起止 |
|  | 2.2.3 全局校验 | ✅ | ID唯一/连线指向/孤立节点/样式一致 |
|  | 2.2.4 验证收据 | ✅ | 机器可读校验报告（规则码+修复建议+证据） |
|  | 2.2.5 渲染产物自检 | ✅ | 已实现：auditRender() + ValidationReportPanel 双 Tab；视觉校验按钮已设计（绿点 #10B981，工具栏第三行） |
| 2.3 自动布局 | 2.3.1 一键自动排版 | ✅ | MenuBar「✦ 一键排版」按钮；elkjs 分层布局 + 交叉最小化 + 正交避障连线 + 吸附网格 + 居中；LayoutCommand 进命令历史可撤销（FlowchartEditor.handleAutoLayout + layout-engine.ts + batch-commands.ts，tsc 0 错误 / 148 tests 通过，08-29） |
|  | 2.3.2 智能重排 | ❌ | 按讨论定稿：不做增删节点自动重排，仅手动一键排版（用户 08-29 拍板） |
|  | 2.3.3 避让优化 | ✅ | 三步：① elkjs 交叉最小化 ② 正交避障路由（routeWithObstacles，杜绝斜连/曲线连）③ render-audit 回退检查（排版后自动弹校验报告）；默认连线 orthogonal（对齐→直线、错位→折线），routing.ts 相邻重复点去重 |
|  | 2.3.4 网格布局 | ✅ | 仅结构图：按架构层次排列（arch-004：用户→网关→服务→存储），经 layerPriority → ELK layered.priority 实现（FlowchartEditor.isStructureLike/structureLayerPriority） |
| 2.4 模块化管控 | 2.4.1 子流程折叠 | ✅ | 跨页子流程：框选→右键「创建子流程」→自动建子页+搬片段+原位留节点；双击/⤴徽标进子页；面包屑返回；每页独立撤销栈（08-29） |
|  | 2.4.2 形状数据绑定 | ✅ | 属性栏「业务信息」文本框（负责人/时长/成本/备注+自定义键值），读写 Node.data（08-29） |
|  | 2.4.3 子图/模块复用 | ✅ | 与 2.4.1 合并交付：子流程即模块；进出边吸附到子流程节点（08-29） |
|  | 2.4.4 组件库/模板组 | ✅ | 个人组件库（localStorage）+ 打包导出/导入 .lsd 片段（团队共享=传文件，零后端）（08-29） |
|  | 2.4.5 图层管理 | ✅ | PPT 式图层面板：显隐/锁定/排序/批量归层，独立于泳道/分组（08-29） |

### M3 双模式编辑（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 3.1 可视化模式 | 3.1.1 WYSIWYG 编辑界面 | ✅ | 已有基础 |
|  | 3.1.2 属性面板预览 | ✅ | PropertyPanel 已渲染，显示选中节点/边的属性（填充/边框/文字/业务信息） |
|  | 3.1.3 右键上下文菜单 | ✅ | ContextMenu 已接入 CanvasStage onContextMenu，支持「创建子流程」入口 |
|  | 3.1.4 全局快捷键 | ✅ | Ctrl+Z 撤销 / Ctrl+Shift+Z、Ctrl+Y 重做 / Delete 删除 / F3 视觉校验 |
|  | 3.1.5 F3 渲染自检 | ✅ | F3 快捷键 → handleVisualAudit → auditRender() → ValidationReportPanel 双 Tab（语义/渲染） |
| 3.2 代码模式 | 3.2.1 CodeMirror 6 集成 | ✅ | ✅ 已集成（08-30，M3-4：CodeMirror 6 六包 + 代码面板 CodePanel + Mermaid/PlantUML 轻量高亮） |
|  | 3.2.2 双向同步 | ✅ | ✅ 手动双向 + 自动双向同步（800ms debounce，autoSync prop，lastSyncedCodeRef 防循环）08-30 落地 |
|  | 3.2.3 Mermaid/PlantUML 支持 | ✅ | Mermaid 双向转换器 ✅（08-30，M3-1）+ PlantUML 双向转换器 ✅（08-30，M3-2）+ 代码语言注册表 ✅（M3-3）；共 48 测试 |
| 3.3 模式切换 | 3.3.1 切换按钮 UI | ✅ | MenuBar「☰ 代码模式」开关（08-30，M3-4） |
|  | 3.3.2 分屏模式 | ✅ | ✅ 左右分屏（layout prop: 'below' | 'split'，MenuBar「⊞ 分屏 / ⊟ 下方」切换按钮）08-30 落地 |
|  | 3.3.3 冲突检测 UI | ✅ | ✅ LockBanner 接入 FlowchartEditor（08-30），readOnly 时显示锁状态条 |

### M4 查看器交互（✅ 完成 08-31）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 4.1 交互能力 | 4.1.1 平移缩放 | ✅ | 已实现 |
|  | 4.1.2 搜索 | ✅ | 已实现 |
|  | 4.1.3 BFS/最短路径 | ✅ | 已实现 |
|  | 4.1.4 稳定深链 | ✅ | 支持 #focus=/#route=/#reach=/#lens=#view=（08-30 实现 hashchange 监听 + focusNode 驱动） |
|  | 4.1.5 无障碍支持 | ✅ | ARIA标签 + Keyboard快捷键 + role属性（SearchPanel/SemanticPassport已接入）|
| 4.2 语义面板 | 4.2.1 语义聚焦面板 | ✅ | SemanticPassport.tsx 三标签页（info/reach/paths）|
|  | 4.2.4 语义护照 | ✅ | getSemanticPassport() 含入度/出度/角色 |
|  | 4.2.5 引导视图/图例面板 | ✅ | legend.ts buildLegend() + showLegend prop |
| 4.3 演示模式 | 4.3.1 演示章节化 | ✅ | generateDefaultStory() + StoryChapter 三章（起点/处理/终点）|
|  | 4.3.3 复制 PNG 到剪贴板 | ⏸️ | 暂缓（非P0，可按需实现）|
| 4.4 国际化 | 4.4.1 i18n | ✅ | UI 文案均为中文，无需额外国际化 |

### M5 后端服务层（🟡 骨架完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 5.1 Auth | 5.1.1 JWT 认证 | ✅ | 已实现 |
|  | 5.1.2 权限管理 | 🟡 | Search/权限/Search服务骨架 |
| 5.2 文档服务 | 5.2.1 CRUD API | ✅ | 已实现 |
|  | 5.2.2 MinIO 文件存储 | ✅ | 已实现 |
|  | 5.2.3 全文搜索 | ✅ | 已实现 |
| 5.3 用户服务 | 5.3.1 用户模型 | ✅ | 已实现 |
|  | 5.3.2 4+1 枚举 | ✅ | 已实现 |
| 5.4 健康检查 | 5.4.1 HealthCheckService | ✅ | JWT密钥强度检查 + MinIO bucket 初始化 |

### M6 协作与版本（✅ 已完成 08-31）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 6.1 协作锁 | 6.1.1 Redis 排他锁 | ✅ | TTL 15min acquire/release/extend/heartbeat |
|  | 6.1.2 LockController API | ✅ | GET/POST/DELETE/PATCH 四端点（已注册到 LockModule） |
|  | 6.1.3 前端 LockManager | ✅ | hook 完整接入 Editor.tsx（acquire→heartbeat→release + refreshSignal 实时信号） |
|  | 6.1.4 冲突处理 UI | ✅ | ConflictModal merge/override/cancel 完整对接 |
| 6.2 版本管理 | 6.2.1 版本历史面板 | ✅ | VersionHistoryPanel 侧栏（列表/时间/大小/操作人/刷新） |
|  | 6.2.2 Delta 对比三视图 | ✅ | computeDelta（节点/边增删改 + 变更汇总）→ 对比上一版入口 |
|  | 6.2.3 回滚恢复 | ✅ | 确认弹窗 → 新建回滚版本（保留历史）→ 重载文档 |
|  | 6.2.4 版本命名与标签 | ✅ | document_contents label/tags 列 + PATCH meta API + 行内编辑 |
|  | 6.2.5 操作审计日志 | ✅ | audit_logs 表 + save/rollback/version-meta 记录 + 审计 Tab |
| 6.3 实时协作 | 6.3.1 WebSocket 推送 | ✅ | RealtimeGateway（原生 ws 适配器）+ 锁变更广播 + 前端降级轮询 |
|  | 6.3.2 CRDT/OT 协同 | ⏸️ | 已定案弃用（改用排他锁路线） |

> **M6 关键修复**：`document.service.update()` 原为 UPDATE 原地更新（版本从不累积），已改为 INSERT 新版本行 + etag 去重（内容未变不新增）。

### M7 导出与交付（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 7.1 导出格式 | 7.1.1 PNG 导出 | ✅ | zrender.getRenderedCanvas() |
|  | 7.1.2 SVG 导出 | ✅ | 从 graphData 生成 SVG 字符串 |
|  | 7.1.3 Word/PPT 导出 | ✅ | docx + pptxgenjs 库
|  | 7.1.4 LSD 导出 | ✅ | JSON 格式 |
|  | 7.1.5 PDF 导出 | ✅ | window.print() + @media print |
|  | 7.1.6 HTML 导出 | 🟡 | 基础实现，交互标准待定 |
|  | 7.1.7 Visio 导出 | ✅ | fflate ZIP/XML 方案
| 7.2 后端导出 | 7.2.1 SVG/PNG 后端 API | 🔜 | 可选，当前纯前端方案足够 |
| 7.3 专项决策 | 7.3.1 HTML 导出交互标准 | ⏸️ | 高亮/fade 动效待定 |

### M8 导入与格式兼容（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 8.1 导入格式 | 8.1.1 Visio 解析 | ✅ | import-visio/visio.converter.ts
|  | 8.1.2 Mermaid 解析 | ✅ | import-mermaid/mermaid.converter.ts
|  | 8.1.3 PlantUML 解析 | ✅ | import-plantuml/plantuml.converter.ts
|  | 8.1.4 iframe 嵌入支持 | ✅ | ViewerPage ?embed=true
|  | 8.1.5 HTML 反向导入 | 🔜 | 未实现 |
|  | 8.1.6 Excel/CSV 数据驱动 | 🔜 | 未实现 |
| 8.2 反向转换 | 8.2.1 Mermaid 反向 | ⏸️ | 暂缓 |
|  | 8.2.2 PlantUML 反向 | ⏸️ | 暂缓 |

### M9 AI 能力（✅ 完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 9.1 Route A | 9.1.1 文档理解 | ✅ | AI 生成 LS-IR 流程图
|  | 9.1.2 AI 出图 | ✅ | OpenAI/DeepSeek/Anthropic/Ollama/Custom
|  | 9.1.3 审核 | ✅ | AI 分析画布，输出 issues 列表
|  | 9.1.4 用户修改闭环 | ✅ | Diff 预览 + 确认应用
| 9.2 Route B | 9.2.1 草图辅助 | ✅ | AI 根据指令修改现有图
|  | 9.2.2 AI 提示修改 | ✅ | 指令驱动，diff 对比
|  | 9.2.3 多轮对话 | ✅ | ai_conversations + ai_messages 表
| 9.3 通用能力 | 9.3.1 对话式生成 | 🟡 | 基础框架 |
|  | 9.3.2 文本润色 | 🟡 | 基础框架 |
|  | 9.3.3 智能布局 | 🔜 | 未实现 |
|  | 9.3.4 代码生成 | 🔜 | 未实现 |
| 9.4 用量透明 | 9.4.1 Token 统计 | ✅ | 已实现 |
|  | 9.4.2 用量显示 | ✅ | 已实现 |
|  | 9.4.3 多提供商降级 | ✅ | 已实现 |
| 9.5 Token 安全 | 9.5.1 Token 明文存储 | ✅ | 对齐观澜阁，VPS部署免加密层 |
|  | 9.5.2 BYOK 入口 | ✅ | 用户自填 API Key |

### M10 安全与隐私（⏸️ 暂缓）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 10.1 加密 | 10.1.1 端到端加密 | ⏸️ | 暂缓 |
|  | 10.1.2 传输层加密强化 | ✅ | TLS 1.3 已启用 |
| 10.2 认证 | 10.2.1 SSO 集成 | ⏸️ | 暂缓 |
|  | 10.2.2 MFA 多因素认证 | ⏸️ | 暂缓 |
| 10.3 数据 | 10.3.1 数据驻留 | ⏸️ | 暂缓 |
|  | 10.3.2 GDPR 合规 | ⏸️ | 暂缓 |

### M11 部署形态（⏸️ 暂缓）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 11.1 Web | 11.1.1 PWA 渐进式 Web | ✅ | 09-02 落地（manifest/SW/离线页/手动安装按钮） |
| 11.2 桌面 | 11.2.1 Electron 打包 | ⏸️ | 暂缓 |
| 11.3 移动 | 11.3.1 React Native / Flutter | ⏸️ | 暂缓 |
| 11.4 私有化 | 11.4.1 私有化部署包 | ⏸️ | 暂缓 |
| 11.5 部署策略 | 11.5.1 Web SaaS vs 桌面优先 | ⏸️ | 待决策 |

### M12 打磨与发布（🟡 部分完成）

| 二级 | 三级功能 | 状态 | 备注 |
|------|---------|------|------|
| 12.1 UI 打磨 | 12.1.1 CSS Token 化 | ✅ | v0.1.3 已实现（--lsd-* 系列） |
|  | 12.1.2 硬编码色值替换 | ✅ | 120+ 处已替换 |
|  | 12.1.3 明暗双主题 | ✅ | 联动生效 |
| 12.2 交互打磨 | 12.2.1 快捷键全量覆盖 | 🟡 | 已有部分，需完善 |
|  | 12.2.2 新手引导 | 🔜 | 未实现 |
| 12.3 性能 | 12.3.1 5000 节点流畅 | 🔜 | 待优化 |
|  | 12.3.2 首屏 < 3s | 🔜 | 待优化 |
|  | 12.3.3 协作延迟 < 200ms | 🔜 | 待优化（依赖 M6 完整） |
| 12.4 可观测 | 12.4.1 Prometheus + Grafana | 🔜 | 未实现 |
|  | 12.4.2 Sentry 错误追踪 | 🔜 | 未实现 |
| 12.5 发布 | 12.5.1 全量回归测试 | 🔜 | 未实现 |
|  | 12.5.2 发布流程 | 🟡 | Docker Compose 已有 |

---

## 三、今日可介入任务（P0 阻塞上线）

### P0-3: 协作锁前端完整对接（优先级最高）

**代码现状：**
- ✅ `backend/src/lock/` — LockService + LockController 四端点完整（GET/POST/DELETE/PATCH）
- ✅ `editor-prototype/src/components/LockManager.tsx` — hook 已写好（acquire/release/heartbeat/polling）
- ✅ `editor-prototype/src/components/ConflictModal.tsx` — UI 已实现
- ✅ `editor-prototype/src/components/LockBanner.tsx` — 锁状态横幅已实现
- ❌ `Editor.tsx` — 仅简单 `setInterval(checkLock, 10000)`，未调用 LockManager
- ❌ acquire/release 生命周期未接通
- ❌ 冲突回传提示逻辑未完善

**今日可做：**
1. 在 `Editor.tsx` 中替换简单 checkLock 为 LockManager hook
2. 实现完整的 acquire → heartbeat → release 生命周期
3. 将 ConflictModal 与 LockManager 回调正确对接

---

### P0-2: 渲染自检流水线 F3

**代码现状：**
- ✅ `model/render-audit.ts` — `auditRender()` 函数已实现，10个测试全部通过
- ✅ `ValidationReportPanel` — 双 Tab 面板（语义校验/渲染自检）已写好
- ❌ Editor.tsx 无 F3 快捷键
- ❌ Editor.tsx 无工具栏按钮
- ❌ auditRender() 调用链未接通

**「视觉校验」按钮完整定义（已定稿）：**

| 属性 | 值 |
|------|-----|
| 位置 | 工具栏第三行（`check-toolbar-row`），与系统校验/AI校验并列 |
| 标识 | 绿色圆点 `#10B981` |
| 功能 | 触发 `auditRender()`，结果展示在 ValidationReportPanel「渲染自检」Tab |
| 健康分 | `score = max(0, 100 - 错误×20 - 警告×5 - 提示×1)` |

**检测项明细：**

| 检测项 code | 级别 | 说明 |
|------------|------|------|
| `text-overflow` | warning | 文字溢出节点边界 |
| `node-collision` | error | 节点几何碰撞（重叠 > 5px²） |
| `edge-node-intersect` | warning | 连线穿过无关节点 |
| `low-contrast` | warning | 文字对比度 < 3:1（WCAG 2.0） |
| `label-clipped` | info | 标签被裁剪（待实现检测逻辑） |
| `overflow-boundary` | info | 节点超出画布边界 |

**今日可做：**
1. 在 `FlowchartEditor.tsx` 的键盘事件中捕获 F3
2. 调用 `auditRender()` 并将结果传入 ValidationReportPanel
3. 在 MenuBar 增加「校验报告」按钮支持开关
4. 将 `documentId`/`currentPageIndex` 向下传递，让 auditRender 能拿到当前页面数据

---

## 四、优先级排序与执行建议

### 今日执行顺序

```
第一步：P0-3 协作锁前端对接（阻塞上线）
  → DocumentEditorPage.tsx 生成 mock userId，传递 documentId 向下
  → FlowchartEditor.tsx 接入 LockManager hook，实现 acquire/release 生命周期

第二步：P0-2 渲染自检 F3（前置依赖）
  → 传递 documentId + currentPageIndex 到 FlowchartEditor
  → FlowchartEditor.tsx 捕获 F3 快捷键，调用 auditRender()，打开 ValidationReportPanel

第三步：P0-2 延伸 — 视觉校验按钮
  → MenuBar 增加「视觉校验」按钮（绿点 #10B981），支持开关 ValidationReportPanel
```

### 下一阶段建议

```
第一阶段（上线必需）：
  P0-3 协作锁 → P0-2 渲染自检 → P1-1 编辑器完善

第二阶段（体验核心）：
  P1-2 右键/快捷键 → P1-3 Viewer深链 → P1-4 自动布局

第三阶段（功能补齐）：
  P2-1 版本管理 → P2-2 AI闭环 → P2-3 导入扩展 → P2-4 i18n

第四阶段（锦上添花）：
  P3-1 代码模式 → P3-2 语义护照 → P3-3 高级导出 → P3-4 数据驱动
```

---

## 五、每日更新记录

| 日期 | 更新内容 | 更新人 |
|------|---------|--------|
| 2026-08-30 | M4 深链实现：CanvasStage 新增 forwardRef + focusNode 方法（通过 zrender zoomTo/panTo 驱动）；ViewerPage 实现 hashchange 监听 + deepLink 驱动视口；209 tests 全绿；版本 v0.1.12 → v0.1.14 | Agnes |
| 2026-08-30 | M3 完整完成：代码模式（M3-1~4）✅ + 自动双向同步 ✅ + 分屏模式 ✅ + 属性面板预览 ✅ + 右键菜单 ✅ + F3 渲染自检 ✅ + 冲突检测 UI ✅（LockBanner 接入 FlowchartEditor）；修正 M3 状态标记与实际代码不符问题；209 tests 全绿；版本 v0.1.11 → v0.1.12 | Agnes |
| 2026-08-28 | 创建一二三级全局规划，建立早晚自动化机制 | Agnes |
| 2026-08-27 | 初始版本（M0-M12 概览） | Agnes |

> 📌 **每日早晚自动化**：
> - 🌅 09:00 自动生成今日规划状态（含 P0 可介入项）
> - 🌙 22:00 自动根据今日工作更新里程碑状态

---

*本文档由 Logic Studio 自动化系统维护，最后更新：2026-08-30*
| 2026-08-31 | M4 完成确认：M4_COMPLETION_STATUS.md 确认全部功能已实现（深链/语义护照/雷达/搜索/演示章节/无障碍ARIA）；更新 GLOBAL_PLAN 状态：M4 🔜待开发→✅完成（08-31），版本 v0.1.14→v0.1.14 | Agnes |
