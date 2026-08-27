# Archify 能力补齐清单（Backlog）v2

> 状态：**待办** · 2026-08-26 登记 · v2 追加"视觉渲染规范"（C 类）
> 来源：与 Archify（tt-a1i/archify）逐项能力对照审查，发现以下能力尚未落地或仅有文档声明。
> 约定：实施时从文档中删除对应行并更新状态，标记实施人/日期。

## 一、文档已声明、代码未实现（优先补）

| # | 能力 | 文档出处 | 现状 |
|---|------|---------|------|
| A1 | **Delta 架构对比**（Before/Delta/After 三视图：新增/删除/语义变化/移动/重路由） | 技术架构 5.5 | viewer 仅有"节点语义对比"，无版本快照 Delta；backend 无 `delta/snapshot/version` 代码 |
| A2 | **WebM 视频导出**（流程动画录制：节点顺序高亮、连线流动） | 技术架构 5.14 | viewer 导出菜单仅 SVG/PNG/分享卡片/打印，无 WebM |
| A3 | **机器可读验证收据**（`validate --json`：规则码、修复建议、证据） | 技术架构 5.5 | 仅 POC `validate_lsd.py`（jsonschema），无结构化错误报告流水线 |
| A4 | **源码证据链接**（节点关联 Git commit 文件行号，SRC n + Git 验证） | 技术架构 5.5 | 文档提及，未实现 |

## 二、Archify 有、完全未借鉴

| # | 能力 | 说明 |
|---|------|------|
| B1 | **稳定链接恢复** | `#focus=<id>` / `#reach=<id>` / `#route=<from>~<to>` / `#lens=<a>~<b>` / `#view=` 精确还原视图状态；当前仅支持 `#文件名.lsd` 锚点加载 |
| B2 | **Route / Reach 分享卡片** | 沿路由追踪、可达性分析后导出带图上下文的分享卡片；当前仅整体缩略图卡片 |
| B3 | **雷达总览（M/MAP）** | 实时概览雷达图，长图导航 |
| B4 | **演示舞台（F）** | 全屏演示模式，隐藏工具栏的专注演示 |
| B5 | **复制 PNG 到剪贴板**（Copy Share Card） | 当前分享卡片仅下载，无一键复制 |
| B6 | **prefers-reduced-motion** | 动画尊重系统"减弱动态"偏好 |
| B7 | **meta.locale 本地化** | `en` / `zh-CN` 界面文案 i18n 结构（users 表已有 locale 字段） |
| B8 | **最后良好实时预览**（desktop 监听循环） | 桌面端监听式预览，失败保留 last-known-good |

## 零、视觉渲染规范（v2 新增，最高优先——用户直接可见的"犯规"）

Archify 页面原文契约：`Swim-lane processes with semantic nodes and anchored edges`。
以下三项我们的 viewer 均未实现，且 Visio 导入示例 `线上授权流程.lsd` 已实测触发。

| # | 规范 | 我方现状（证据） | Archify 要求 |
|---|------|------------------|--------------|
| C1 | **泳道头与角色名位置** | Visio 泳道头是 18px 高 rect 节点，被当普通节点渲染，label 强制 `text-anchor=middle` 居中（`viewer-render.js` 156 行，无视数据 `textAlign:left`）；泳道背景带只是组内节点包围盒（41-60 行） | 泳道头独立标签区（顶部/左侧），角色名写在头部，与节点区域分离 |
| C2 | **锚定端口 + 正交连线布线** | edge 只有 `from/to/style`，无 `points`、无 `ports`；无 points 时 `M 中心 L 中心` 直线（`viewer-render.js` 87-91 行） | anchored edges：边从节点固定端口引出，跨泳道走正交折线，避开节点重叠 |
| C3 | **语义节点 + 关系线型体系** | 节点仅按 `TYPE_COLOR` 上色，无组件类型图标；连线仅 classic 箭头单色 | 7 类语义组件（Web/API/DB/Cloud/Security/Bus/External）类型化颜色+图标；call/data/event/security/state 五类关系用线型/颜色区分 |
| C4 | **泳道内布局规范** | 无泳道内对齐/间距布局算法，节点坐标直接来自 Visio 原样 | lane by lane：节点按泳道分组、沿主轴对齐、间距统一 |

> 判定依据：`viewer-render.js`（渲染引擎）+ `examples/visio-import/线上授权流程.lsd`（实测数据）逐行核对，非仅凭文档。

## 三、不适配场景（可合理放弃，不纳入待办）

- CLI 工具链（doctor/demo/guide/validate/preview/deliver）：archify 是 Agent Skill 靠 CLI 交付；本项目为 web 应用，验证流水线落到后端/前端逻辑。
- 部署所有权失败关闭：面向生产部署审查，非流程图工具需求。

## 建议实施顺序（供排期参考）

1. **C1–C4 视觉渲染规范**（泳道头/正交布线/语义体系——用户直接可见的"犯规"，优先级最高）
2. **B1 稳定链接恢复**（用户可见、改动局部、收益高）
3. **A1 Delta 对比**（配合版本快照，依赖 backend）
4. **A2 WebM 导出**（依赖前端动画录制）
5. **B3 雷达总览 / B4 演示舞台**（查看器增强，低风险）
6. **A3 验证收据 / A4 源码证据**（后端 + AI 链路）
7. **B5–B8**（打磨项，随迭代顺手做）
