# fireworks 方法论借鉴到思图 — 差距分析与落地方案 v1

> 定位：设计归档文档（只归档设计、不动代码）。依据外部参考仓库 [yizhiyanhua-ai/fireworks-tech-graph](https://github.com/yizhiyanhua-ai/fireworks-tech-graph)（Agent Skill，NL → 几何自检 SVG/PNG/GIF/HTML 图表）的方法论，映射思图现状，给出可落地借鉴项与明确不借鉴项。
>
> ✅ 实施状态（2026-09-03 更新，代码已按本方案落地）：**P1 / P3 / P2-② 已实现并通过验证；P2-① 已实现并挂接后端；仅剩 P2「真实端到端验证」待环境就绪（backend + Postgres + BYOK key）。**
>
> 结论先行：**fireworks 真正值得借鉴的不是「NL 生成 SVG」这条产品路径（思图已有交互画布 + .lsd IR，更强），而是它的「质量保证闭环」——确定性几何校验 + 语义契约 fail-closed + 有界修正 + 诚实声明 + 回归基线。** 思图结构性校验（语义校验器）已有、视觉闭环半有，缺的是「产物几何/构图质量的无损校验层」与「把它挂到导入与 AI 出图两条链路上的门」。下文给出 3 项低成本高价值落地提案与落地顺序。

---

## 1. fireworks 方法论精华（原文证据）

| # | 方法论守则 | 实现载体 | 关键机制 |
|---|---|---|---|
| G1 | **语义契约 fail-closed** | `semantic_contracts.py`（695 行，C4/cloud/event/ops 四套 profile） | 生成前先校验输入事实是否齐备：缺 actor/存储/流向/标签等关键事实 → **拒绝生成**（fail-closed），不靠模型补全编造 |
| G2 | **确定性几何校验** | `validate_svg.py`（962 行）+ `fireworks_geometry.py`（346 行） | XML 结构 + 几何双检：边分段采样检测「箭头穿节点」「边交叉」「越界」，全为纯 Python 可确定算法，非 LLM 判断 |
| G3 | **构图质量契约** | `composition_quality.py`（272 行） | 对齐、间距、标签碰撞等排版质量分，与 G2 的「会不会画错」互补（G3 管「画得美不美」） |
| G4 | **Loop Engineering（评估而非断言）** | SKILL.md 主流程 | 生成 → 确定性校验 → PNG 视觉回读 → **有界修正（≤2 轮）** → 诚实声明 `validation: passed` / `visual_review: passed\|skipped`。不假装「生成即正确」 |
| G5 | **版本化 IR + fixtures 回归基线** | `diagram_ir.py`（202 行）+ `quality-baseline` | 生成中间表示（IR）独立于最终渲染；质量基线 fixture 防回归（改校验器不破坏历史通过样本） |

一句话概括：**「Evaluate don't assert」——每次产出都过可确定的质量闸，过不了就修（有轮次上限），修不好就如实上报，绝不静默交付劣质图。**

---

## 2. 思图现状差距映射

按上文 G1–G5 逐项对照思图真实模块（源码级定位，2026-09-02 核对）：

| 方法论守则 | 思图对应物（模块） | 现状 | 差距 |
|---|---|---|---|
| G1 语义契约 | `model/semantic-validator.ts`（validateSemantics，22 条 RuleCode，按 diagramType 分派：wf-*/arch-*/sm-*/seq-*/global-*） | 🟡 **半有**：对**已存在**的图做结构语义校验（环路/死端/孤立/泳道越界…），error/warning 分级 + path + fixable | 只校验「图的结构是否合理」，**不校验「出图前输入事实是否齐备」**。fireworks 的 fail-closed（缺事实拒绝生成）在 M9 AI 出图链路缺失——目前 AI 若理解错/缺字段会继续画并编造，而不是拒绝 |
| G2 产物几何校验 | `model/validate.ts`（validateDocument，.lsd 结构校验）；`render/geometry.ts`（已备：rectsOverlap/detectCollisions/**segmentsIntersect**/**segmentIntersectsRect**/**polylineIntersectsRect**/**sampleBezier** 等）；`render/routing.ts`（正交/贝塞尔避障布线） | 🔴 **缺**：几何**原语**已齐（本可复用），但**没有校验消费层**——没有任何「渲染产物级」的几何闸（箭头穿节点/边交叉/越界）独立跑在 pageToSpecs 产物上 | 布线器（routing.ts）本身避障，交互手画图基本不会穿节点；但**导入的图（Mermaid/PlantUML→.lsd）与 M9 AI 出图不经思图布线器**，其节点坐标与边路径是外部给定，无任何几何体检即入库/上屏 |
| G3 构图质量 | （无对应模块） | 🔴 **缺**：对齐/间距/标签碰撞体检不存在。`commands/batch-commands.ts` 有 AlignCommand/DistributeCommand/LayoutCommand（**修复**手段），但无**检测**手段 | 缺「质量报告 → 一键修复」闭环中的报告侧。模板/示例/AI 出图是否美观全靠人眼 |
| G4 视觉回读闭环 | M9 AI 双路线（文档导入→AI 出图→**审核**；手绘→AI 辅助）；`render/canvas/specsToSVG.ts`（SVG 导出） | 🟡 **半有**：审核是**人工**视觉回读（产品既定流程合理）；但缺「机器确定性校验先过一遍」→ 人工只需看剩余少数问题 | 无「G2+G3 先闸 → 有界修正（≤2 轮）→ 诚实声明」的自动段。人工审核被低质图淹没；AI 出图质量无量化记录、无回归 |
| G5 IR + 回归基线 | `.lsd`（JSON IR，已版本化）；vitest 222 tests / 22 files；`render/c7-examples.test.ts` 已用 `parseLsdText` 全量解析 examples/netsec 两个 .lsd 示例断言 0 error | 🟢 **已有**：.lsd 即 IR，且已具备示例级回归（C7 示例） | 基线只覆盖「解析成功」，未覆盖「渲染产物几何/构图达标」。可低成本扩展 |

**差距总括**：思图有「结构语义」（G1 一半）、有全部几何**原语**（G2 一半）、有 IR 与示例回归（G5），独缺把三者串起来的**「产物质量校验层 + 链路闸」**。缺的不是算法，是编排。

---

## 3. 落地提案（3 项，高价值低成本）

> ✅ 实施状态：P1 / P2 / P3 均已落地，详见第 7 节「实施记录」。本节保留原始提案描述。

### 提案 P1：产物几何 lint 闸（对 pageToSpecs 产物）

- **动机**：`render/canvas/specs.ts:631 pageToSpecs(nodes, edges, lanes?, phases?) → PageDraw` 是**唯一渲染汇聚点**（CanvasStage 与 specsToSVG 同源），ShapeSpec 全部携带确定性几何（rect x/y/w/h、polyline points）。在其后挂一个纯数据 lint 即覆盖交互画布/导入/AI 三条路径，且渲染无关、可单测。
- **做法（复用几何原语，只写消费层）**：
  1. 新建 `render/quality/lint.ts`：`lintPageDraw(draw: PageDraw): QualityReport`。检测项先做 3 条：
     - `edge-through-node`：对每条 `EdgeDraw` 的折线分段，用 `polylineIntersectsRect`（已存在）扫非相邻节点矩形；
     - `edge-crossing`：用 `segmentsIntersect`（已存在）扫边-边交叉（相邻共享端口边放行）；
     - `node-overlap`：`detectCollisions`（已存在）扫节点矩形重叠。
     - 结构与 validate.ts 对齐：`{ valid, issues: {code, severity:'error'|'warning', path, affectedIds}[] }`。
  2. 闸的挂点（**先只读展示，不拦截交互**）：属性面板/诊断条提示 + 一键定位（affectedIds → 选中高亮）。交互手画场景因布线器避障通常仅剩 warning，不弹窗打扰。
- **验收**：新增 `render/quality/lint.test.ts`，用 C7 两个 .lsd 示例（examples/netsec）构造 page → pageToSpecs → lint，断言 0 error；另造 1 个恶意样例（手移节点压到边上）断言 error 命中。全量 vitest 保持绿。

### 提案 P2：M9 AI 出图质量门（G1 + G2/G3 + 有界修正）

- **动机**：M9 双路线的「文档导入→AI 出图→审核」目前是**裸生成 + 裸人工**。加一道机器闸把 AI 出图质量从「人挑」变成「机器先过、人只看剩余」。
- **做法（三段，全部在 .lsd/page 层做，不依赖后端）**：
  1. **语义契约前置（G1 fail-closed）**：AI 出图前，由提示词模板 + 一个轻量 `assertInputComplete()`（读待转换文档/手绘文本，检查该 diagramType 的关键事实：入口/出口、actor、流向描述、图元标签），**缺事实 → 返回需补信息清单，拒绝生成**。落点：M9 的 prompt 层 + 新增 `model/ai-contract.ts`（各 diagramType 一份事实清单，镜像 semantic-validator 的 RuleCode 分派风格）。
  2. **产物质量闸（G2+G3）**：AI 产出 .lsd → `validateDocument`（结构）+ `validateSemantics`（结构语义）+ P1 lint（几何）三层连跑，质量报告回灌给 AI 做**有界修正：≤2 轮**，第 2 轮仍不过则**如实降级交付**——把报告写入结果元数据 `{ aiQuality: { validation:'passed'|'failed', visualReview:'human' , issues: [...] } }`（对应 fireworks `validation/visual_review` 诚实声明）。
  3. **构图质量（G3）后置为建议**：对齐/间距/标签碰撞仅输出 warning + 提供「一键排版」入口（复用 LayoutCommand/AlignCommand），不拦截。
- **验收**：vitest 单测覆盖「缺事实拒绝」「恶意坐标被 lint 拦」「2 轮修正后声明字段正确」三类用例；人工评审一次 AI 出图全链路。

### 提案 P3：showcase 级质量回归基线（复用 C7 fixtures）

- **动机**：G5 思图已有 .lsd 示例回归（解析层），缺「渲染产物达标」断言，导致校验器/渲染器日后改动可能悄悄劣化示例观感而不自知。
- **做法**：在 `render/quality/lint.test.ts` 之上建立基线清单：`examples/netsec/*.lsd` + 现有核心 .lsd 样例 → parse → pageToView → pageToSpecs → **lint 断言 0 error + 关键构图指标落档**（对齐容差、最小间距、重叠面积=0）。任一新提交若让基线劣化，CI 失败并指出回归项。
- **验收**：基线表文件（如 `examples/quality-baseline.json`）+ 测试引用；文档 `testing-strategy-v1.md` 增补一节说明基线维护约定。

---

## 4. 明确不借鉴（Non-goals）

| fireworks 做法 | 为何不借鉴 |
|---|---|
| Python 手写 SVG 生成管线（NL → 语法树 → SVG 字符串） | 思图是**交互式画布**产品：SVG 只是导出格式之一，中间态是 .lsd IR + zrender Canvas，比离屏生成强；照搬等于另起一条死路 |
| 全套语义 profile（C4/cloud/event/ops） | 思图已有 5 类 diagramType 语义规则（semantic-validator），只需**补 fail-closed 前置段**，不引入第二套分类体系 |
| GIF/动效链路（motion.py 2372 行，逐帧校验） | 思图动效（流动虚线动画、GIF 导出 B5）是引擎运行时能力，非校验问题，无借鉴价值 |
| 把「人工审核」替换成「像素级视觉回读」 | 思图 M9 审核环节本就由**人在画布上审核**（更强的人机回读）；像素断言留给离线回归（P3 可选）即可，不做在线 headless 截图闸 |

---

## 5. 落地顺序与依赖

| 序 | 项 | 依赖 | 预估体量 |
|---|---|---|---|
| 1 | **P1** 产物几何 lint + 诊断条展示（纯前端，无后端依赖） | 无 | ~1 文件 + ~80 行测试 |
| 2 | **P3** 质量基线接入 P1 lint（顺手，成本≈0） | P1 | ~1 基线 JSON + 测试引用 |
| 3 | **P2-①** ai-contract 事实清单 + 拒绝路径 | M9 提示词模块 | ~1 文件 |
| 4 | **P2-②** AI 出图三层质量闸 + ≤2 轮修正 + 元数据声明 | P1、P2-① | 主工作量，集中在 M9 编排 |
| 5 | P2-③ 构图质量 warning + 一键排版联动 | P2-② | 小 |

依赖关系：P1 ← P3 ← P2-②；P2-① 独立可先行。P1+P3 可在下一次前端迭代顺手完成，无需后端/环境。

---

## 7. 实施记录（2026-09-03 · P1 + P3 已落地）

> 状态：P1 ✅ / P3 ✅ / P2 ✅（P2-① 生成前契约 + P2-② 三层质量闸已落地，见 §7.3）。本节记录落地时与设计假设的**真实差异**，供后续沿用。

### 7.1 真实落点（两处设计假设被代码修正）

1. **既有自检器已存在，P1 是「升级」而非「新建」**：
   - `model/render-audit.ts`（auditRender）早已存在并已在 `FlowchartEditor.tsx` 驱动报告面板（F3 / 一键排版后自检）。
   - 但它检测连线的路径是 **`computeEdgePoints` 假路径**（中心直线+单拐角），与画布真实布线（正交避障/贝塞尔）不符 → 会漏报/误报；
   - 且它把 **zone 容器当普通节点**参与碰撞/穿线检测 → 会把「节点叠在区域内」的正常结构图误报成碰撞。
   - → P1 落点从「另起 render/quality/lint.ts」改为 **`render/geometry-lint.ts`（新增）+ 编辑器调用点合并**。
2. **M9 是后端驱动**：`backend/src/ai/ai.service.ts`（Route A/B/Audit），`_parseLsdFromAiResponse` 只做 JSON 抽取无质量闸；而闸所需的三层校验器全在前端包。
   - → P2 需拍板闸的位置（见 §7.3）。

### 7.2 已交付物

| 文件 | 内容 |
|---|---|
| `editor-prototype/src/render/geometry-lint.ts`（新） | `lintGeometry(viewNodes, viewEdges)`：以 `pageToSpecs` **真实 polyline 几何**做确定性自检。3 规则：`node-collision`（zone 豁免）/ `edge-node-intersect`（矩形收缩 1.5px + 非相邻 + zone 可穿越）/ `edge-crossing`（新规则：共享端点邻域 4px 与同源扇出不误报、平行共线重叠也判）。输出复用 `AuditIssue/AuditReport` + 扩展 `metrics`（供基线） |
| `model/render-audit.ts`（改） | `AuditCode` 联合 + `'edge-crossing'` |
| `FlowchartEditor.tsx`（改） | 视觉校验（F3/排版后）＝ auditRender **估计类**（文本/对比度/字号/可点/边界，剔除其假路径两几何规则）＋ lintGeometry **几何类**合并；新增 `handleAuditNavigate`（edge id→回退 source 节点）接面板「定位到节点」 |
| `components/ValidationReportPanel.tsx`（改） | 补 `edge-crossing` 中文标签「连线交叉」 |
| `render/geometry-lint.test.ts`（新） | 6 恶意用例（重叠/穿节点/交叉/同源扇出不误报/zone 豁免/健康分）+ 2 fixtures 基线 |

**验证**：tsc 0 error；全量 vitest **230 passed / 23 files**（基线 222 + 8）。

### 7.3 P3 基线实测回填 & P2 落地

- **fixtures 基线快照**（2026-09-03 实测，硬契约 errors=0 之外均为 warning）：
  - 企业网络安全分区架构.lsd → throughNodeEdges=1, crossingPairs=2
  - Web 应用网络拓扑.lsd → throughNodeEdges=1, crossingPairs=0
  - 说明：这些 warning 是**真实几何自检才能发现的信号**（旧假路径 render-audit 看不到），也提示示例布局存在可改进点（后续可手动重排使指标下降并同步更新基线）。
- **P2 已完成（2026-09-03 午后）**：按此前推荐的**方案 C** 落地——
  - **P2-② 三层质量闸**：`AiModal.tsx` Quality Gate（Route A/B 结果自动跑 validateDocument + validateSemantics + lintGeometry 三层）；「修复质量问题」把 issue 清单发回后端 `refine` 端点，**≤2 轮有界重生成**，第 2 轮仍不过则降级交付并把诚实声明写入 `meta.aiQuality: {validation: passed|check|failed, visualReview:'human', issuesCount, attempts}`（前端循环上限 + 后端剩余轮次共同保证）。
  - **P2-① 生成前输入契约（fail-closed，本次新增）**：新增 `backend/src/ai/ai-contract.ts`（纯函数 checkRouteAContract / checkRouteBContract）并挂接 `AIService._generateFromText` 与 `routeB` 在调用 LLM **之前**——文档空/过短（<20 有效字 error）/缺流程信号、指令空/缺操作动词时**拒绝生成**并返回补信息清单，不调 LLM、不烧 token。为何放后端：Route A 的文档文本只在后端 docParse 之后存在（.docx 亦此层），且后端 jest 可离线纯单测（`ai-contract.spec.ts` 10 例绿）。
  - 验证：backend `tsc` 0 error（顺带修复 `ai.service.ts` 构造函数内非法 `await this.db.connect()` 的预存 TS1308 语法错误，改为 `void connect().catch(log)`，与既有 `if (!this.db)` 守卫一致）；`ai-contract.spec.ts` 10/10 绿。
  - **存量 backend 测试修复（09-03 收尾）**：`app.controller.spec.ts` / `roles.decorator.spec.ts` / `roles.guard.spec.ts` / `permission.service.spec.ts` 四个 09-02 写的 spec 用 vitest 语法（`import from 'vitest'` / `vi.fn` / `vi.mock`），但 backend 测试 runner 是 **jest（devDeps 无 vitest）**，导致 `npm test` 4/5 套件失败。已全部转为 jest 风格（删 vitest import 用全局、`vi.fn→jest.fn`、`vi.mock→jest.mock`、mock 对象类型用 `jest.Mock`、decorator 目标改用真实函数），并修 spec 内预存 TS 类型错误。验证：backend jest **5/5 suites / 27 tests 全绿**，`tsc --noEmit` 0 error。

---

## 6. 附：外部参考资产速查

- 仓库：github.com/yizhiyanhua-ai/fireworks-tech-graph（≈11.1k★ / 891 forks，Agent Skill for Claude Code & Codex）
- 能力：NL → 12 视觉风格 / 14 种 UML 的几何自检图；纯 Python stdlib 实现全部校验器- 模块规模：semantic_contracts.py 695 / validate_svg.py 962 / fireworks_geometry.py 346 / composition_quality.py 272 / diagram_ir.py 202 / motion.py 2372（行）
- 方法论本质：**Evaluate don't assert**（生成后必过确定性闸，有界修正，诚实声明）
