# UI 规范合规性专项审计报告

> 审计日期：2026-09-01
> 参考文档：`docs/ui-layout-spec-v1.md`（定稿记录 2026-08-27）
> 审计范围：顶部工具栏、左侧栏、右侧属性面板、配色方案

---

## 一、审计结论摘要

| 区域 | 合规度 | 问题数量 | 严重等级 |
|------|--------|----------|----------|
| 顶部工具栏 | ⚠️ 部分合规 | 3 | P1 |
| 左侧栏（ShapePanel） | ❌ 不合规 | 5 | P0 |
| 右侧属性面板 | ❌ 不合规 | 4 | P0 |
| 配色方案（CSS Variables） | ✅ 基本合规 | 0 | - |
| 折叠/展开机制 | ❌ 缺失 | 2 | P0 |

**总体评估**：定稿文档已发布，但正式编辑器未完整实现左侧栏和右侧面板的规范布局。顶部工具栏有部分功能缺失。需立即修复 P0 问题。

---

## 二、左侧栏（ShapePanel）合规分析

### 2.1 定稿要求 vs 实际实现

| 规范项 | 定稿要求 | 实际实现 | 状态 |
|--------|----------|----------|------|
| 默认宽度 | 260px | 48px（收起状态） | ❌ 不合规 |
| 展开状态宽度 | 拖拽手柄调整，默认 260px | 无展开实现 | ❌ 不合规 |
| 折叠按钮位置 | 固定在库切换 tab 行右侧 | 独立按钮，非固定位置 | ⚠️ 部分合规 |
| 分类标签 | 完整名称：基础/流程图/结构图/时序图/状态机/所有 | 单字母缩写："流"/"结"/"时"/"状"/"自" | ❌ 不合规 |
| 搜索框 | 顶部有搜索框 | 无搜索框 | ❌ 不合规 |
| 连线库 tab | 形状库/连线库两个 tab | 无连线库 tab | ❌ 不合规 |
| 内容网格 | 3 列网格，纵向滚动 | 1 列布局 | ⚠️ 部分合规 |
| 边栏分隔线 | 右侧 1px 分隔线 | 有 | ✅ 合规 |

### 2.2 问题详情

**P0-1：默认宽度缺失**
- 位置：`editor-prototype/src/components/ShapePanel.tsx` L96
- 问题：`width: 48` 硬编码为收起状态，无 260px 展开状态
- 影响：用户打开编辑器看不到完整形状库

**P0-2：分类标签显示单字母**
- 位置：`editor-prototype/src/components/ShapePanel.tsx` L42
- 代码：`{cat.label[0]}` 仅显示首字符
- 定稿要求：显示完整名称（基础/流程图/结构图/时序图/状态机/所有）

**P0-3：缺少搜索框**
- 定稿明确在第 2.1 节展示"搜索框"位于面板顶部
- 当前实现无此功能

**P0-4：缺少连线库 tab**
- 定稿第 2.2 节：形状库/连线库两个 tab 对称
- 当前 ShapePanel 只实现形状库，无连线库切换

**P0-5：无拖拽手柄**
- 定稿第 4.2 节：右侧手柄 `resizeHandleLeft` 可拖拽调整宽度
- 当前实现无此功能

---

## 三、右侧属性面板（PropertyPanel）合规分析

### 3.1 定稿要求 vs 实际实现

| 规范项 | 定稿要求 | 实际实现 | 状态 |
|--------|----------|----------|------|
| 默认宽度 | 220px | 280px（硬编码） | ❌ 不合规 |
| 折叠按钮位置 | 标题行右侧 | 无折叠按钮 | ❌ 不合规 |
| 折叠后展开按钮 | 边缘独立 `◂` 按钮 | 无此功能 | ❌ 不合规 |
| 拖拽手柄 | 左侧 `resizeHandleRight` | 无此功能 | ❌ 不合规 |
| 批量操作区 | 不应在右侧面板重复 | 存在"批量操作"区块 L135-187 | ❌ 违规 |
| 边框 | 左侧 1px 分隔线 | 有 | ✅ 合规 |

### 3.2 问题详情

**P0-6：宽度硬编码错误**
- 位置：`editor-prototype/src/components/PropertyPanel.tsx` L106, L123
- 代码：`width: 280`
- 定稿要求：220px
- 偏差：+60px（多 27%）

**P0-7：批量操作重复实现**
- 位置：`editor-prototype/src/components/PropertyPanel.tsx` L135-187
- 定稿第 3.5 节明确："批量操作（对齐、格式刷）已在顶部工具栏第二行实现，右侧栏不再重复提供"
- 当前 PropertyPanel 重复实现了格式刷、对齐、分布等功能
- 问题：导致功能冗余、界面混乱

**P0-8：缺少折叠/展开机制**
- 定稿第 4.1 节：折叠按钮 → 面板收起至宽度 0 → 边缘出现独立展开按钮
- 当前 PropertyPanel 无折叠功能

**P0-9：缺少拖拽手柄**
- 定稿第 4.2 节：左侧手柄 `resizeHandleRight` 可拖拽
- 当前 PropertyPanel 无此功能

---

## 四、顶部工具栏（MenuBar）合规分析

### 4.1 定稿要求 vs 实际实现

| 规范项 | 定稿要求 | 实际实现 | 状态 |
|--------|----------|----------|------|
| 布局结构 | 三行布局 | 三行布局（row + checkRow） | ✅ 合规 |
| 第一行分组 | 文件/撤销重做/工具/插入 | 文件/撤销重做/排版/代码模式/保存/导出/主题 | ⚠️ 部分合规 |
| 第二行分组 | 排列/格式/视图 | 排列/格式/视图 | ✅ 合规 |
| 第三行校验 | 系统/AI/视觉 三按钮 | 系统(AI 禁用)/AI(禁用)/视觉 | ⚠️ 部分合规 |
| 分组拖拽 | 可拖拽调整分组顺序 | 无拖拽功能 | ❌ 不合规 |
| 模板下拉 | 点击展开下拉菜单 | 无此功能 | ❌ 缺失 |
| 工具按钮 | 选择(V)/移动(M)/连线 | 无模式切换按钮 | ❌ 缺失 |
| 插入按钮 | 节点/连线按钮 | 无插入按钮 | ❌ 缺失 |
| 按钮样式 | 激活态蓝色底 | 部分按钮有高亮 | ⚠️ 部分合规 |

### 4.2 问题详情

**P1-1：缺少分组拖拽功能**
- 定稿第 1.4 节：每个分组 `.group` 可拖拽，支持跨行放置
- 当前 MenuBar 无此功能

**P1-2：缺少模板下拉菜单**
- 定稿第 1.5 节：模板按钮展开下拉（流程图子菜单/结构图/时序图/状态机）
- 当前无此功能

**P1-3：缺少工具模式按钮**
- 定稿第 1.1 节：选择(V)/移动(M)/连线 三个模式按钮
- 当前无此功能

**P1-4：缺少插入按钮**
- 定稿第 1.1 节：节点/连线插入按钮
- 当前无此功能

**P1-5：校验行按钮状态异常**
- 位置：`editor-prototype/src/components/MenuBar.tsx` L287-288
- 问题："系统校验"和"AI 校验"按钮被 `disabled` 禁用
- 定稿要求：三个按钮均应可用

---

## 五、配色方案合规性

### 5.1 CSS Variables 使用情况

**✅ 合规项：**
- `index.css` 已完整定义双主题变量（深色/浅色）
- 语义色 token：`--lsd-sem-frontend`, `--lsd-sem-backend`, `--lsd-sem-database`, `--lsd-sem-security`, `--lsd-sem-cloud`, `--lsd-sem-message`, `--lsd-sem-external`
- 填充色 token：`--lsd-sem-*-fill` 系列
- 阴影层级：`--lsd-shadow-sm/md/lg/xl`
- 透明度 token：`--lsd-opacity-hover/active/disabled/mask/overlay`

**⚠️ 注意事项：**
- 部分组件仍硬编码颜色值（如 `#10B981`, `#3B82F6`），建议统一使用 token
- `MenuBar.tsx` L413 有语法错误：`border: '1px solid var(--lsd-border)', color: 'var(--lsd-text)', background: 'transparent', fontWeight: 600,` 缺少属性名

---

## 六、FlowchartEditor 主布局合规性

### 6.1 整体布局结构

检查 `editor-prototype/src/FlowchartEditor.tsx` L956-995：

```tsx
<div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
  <MenuBar ... />
  <div ref={contentRef} style={{ flex: 1, display: 'flex', flexDirection: ... }}>
    <div style={{ flex: 1, display: 'flex', flexDirection: 'row' }}>
      {/* 画布区 */}
      <div style={{ flex: 1, ... }}>...</div>
      {/* 右侧栏？ */}
    </div>
    {/* 代码面板（codePanelLayout === 'split' 时） */}
  </div>
</div>
```

**发现问题：**
- ❌ **缺少左侧栏（ShapePanel）集成**：FlowchartEditor 未导入和使用 ShapePanel 组件
- ❌ **缺少右侧栏拖拽调整**：PropertyPanel 宽度硬编码，无拖拽手柄
- ⚠️ **缺少折叠状态管理**：无 leftPanelOpen/rightPanelOpen 状态

---

## 七、修复优先级建议

### P0（必须修复，阻塞用户体验）

| 编号 | 问题 | 涉及文件 | 工作量估算 |
|------|------|----------|-----------|
| P0-1 | ShapePanel 默认宽度改为 260px | ShapePanel.tsx | 1h |
| P0-2 | ShapePanel 分类标签显示完整名称 | ShapePanel.tsx | 0.5h |
| P0-3 | ShapePanel 添加搜索框 | ShapePanel.tsx | 2h |
| P0-4 | ShapePanel 添加连线库 tab | ShapePanel.tsx + symbols.ts | 2h |
| P0-5 | PropertyPanel 宽度改为 220px | PropertyPanel.tsx | 0.5h |
| P0-6 | PropertyPanel 移除批量操作区 | PropertyPanel.tsx | 1h |
| P0-7 | FlowchartEditor 集成 ShapePanel | FlowchartEditor.tsx | 2h |
| P0-8 | 添加折叠/展开状态管理 | FlowchartEditor.tsx | 1.5h |
| P0-9 | 添加拖拽手柄 | FlowchartEditor.tsx + CSS | 2h |

**P0 总工作量：约 12.5 小时**

### P1（建议修复，提升功能完整性）

| 编号 | 问题 | 涉及文件 | 工作量估算 |
|------|------|----------|-----------|
| P1-1 | 分组拖拽功能 | MenuBar.tsx | 4h |
| P1-2 | 模板下拉菜单 | MenuBar.tsx | 2h |
| P1-3 | 工具模式按钮（V/M/连线） | MenuBar.tsx + Editor.tsx | 2h |
| P1-4 | 插入按钮 | MenuBar.tsx | 1h |
| P1-5 | 修复校验按钮 disabled 状态 | MenuBar.tsx | 0.5h |
| P1-6 | 修复 MenuBar.tsx L413 语法错误 | MenuBar.tsx | 0.5h |
| P1-7 | 颜色值统一使用 CSS tokens | 多个组件 | 3h |

**P1 总工作量：约 13 小时**

---

## 八、建议修复顺序

```
第 1 轮（P0-核心布局）：
  1.1 修复 PropertyPanel 宽度 280→220px
  1.2 移除 PropertyPanel 批量操作区
  1.3 ShapePanel 修复分类标签（单字母→完整名称）
  1.4 FlowchartEditor 集成 ShapePanel 到左侧
  1.5 FlowchartEditor 添加左右面板折叠状态

第 2 轮（P0-交互增强）：
  2.1 ShapePanel 添加拖拽手柄
  2.2 PropertyPanel 添加拖拽手柄
  2.3 实现折叠/展开机制（边缘按钮）

第 3 轮（P1-功能补齐）：
  3.1 MenuBar 分组拖拽
  3.2 MenuBar 模板下拉
  3.3 工具模式按钮
  3.4 插入按钮
  3.5 搜索框（ShapePanel）
  3.6 连线库 tab（ShapePanel）
```

---

## 九、待确认事项

1. **ShapePanel 默认展开还是收起？**
   - 定稿："默认宽度 260px"暗示默认展开
   - 需确认：是否允许默认收起？

2. **PropertyPanel 折叠后边缘按钮是否必需？**
   - 定稿明确要求"独立展开按钮"
   - 需确认：是否保持此设计？

3. **批量操作区的删除范围？**
   - 定稿明确"右侧栏不再重复提供"
   - 需确认：是否完全删除还是保留为"快捷操作"？

4. **连线库的实现深度？**
   - 定稿描述了线型组/单向箭头组/双向箭头组/无箭头组
   - 需确认：是否需要完整实现还是仅 tab 框架？

---

## 十、附录：相关文件清单

| 文件 | 状态 | 说明 |
|------|------|------|
| `docs/ui-layout-spec-v1.md` | 定稿 | UI 规范基准文档 |
| `editor-prototype/src/components/ShapePanel.tsx` | ❌ 不合规 | 左侧栏组件，需大量修改 |
| `editor-prototype/src/components/PropertyPanel.tsx` | ❌ 不合规 | 右侧栏组件，需宽度+批量操作修复 |
| `editor-prototype/src/components/MenuBar.tsx` | ⚠️ 部分合规 | 顶部工具栏，需拖拽+模板菜单 |
| `editor-prototype/src/FlowchartEditor.tsx` | ❌ 不合规 | 主布局，需集成左侧栏+折叠状态 |
| `editor-prototype/src/index.css` | ✅ 合规 | 配色方案完整 |

---

**审计完成时间：2026-09-01 11:32 GMT+8**
**下一步：等待用户确认修复优先级和待确认事项后开始实施**

---

## 十一、复盘补录（2026-09-06）：空态页交互盲区教训

### 事故
生产首次登录（全新空库）→ 文档列表空态页三按钮（新建空白文档 / 导入文档 / 从模板创建）点击全部无反应。

### 根因（代码层）
`DocumentListPage.tsx` 在 `docs.length === 0 && !loading` 时提前 `return <EmptyState>`，而 EmptyState 三按钮的 handler 引用（新建标题输入框 `newTitleRef`、`<ImportModal>`、`<TemplateModal>`）全部渲染在下方"非空"主分支 —— 空态下未挂载：新建 `focus()` 到 null、导入/模板仅置 state 但弹窗不出现。修复 commit `a2c0fbe`。

### 根因（审计层）—— 本次教训
M7 UI 审计基于**本地开发库（有存量文档）**执行，`DocumentListPage` 走非空分支，**空态分支从未被渲染、从未被点击验证** → 审计盲区。

### 审计方法论补强（后续审计强制项）
1. **空态/边界态必须实测**：全新空库首屏（零文档、零模板、零数据）的所有入口按钮逐一真实点击，验证可达预期结果（创建/弹窗/跳转）。
2. **审计环境必须含"空库"态**：不能用仅含存量数据的库做唯一审计依据。
3. **组件 handler 依赖检查**：提前 `return` 的分支，其按钮 handler 引用的 ref/Modal 必须同分支可见，或走不依赖未挂载 DOM 的路径（直接调 API/导航）。

---

## 十一、复盘补录（2026-09-06）：空态页交互盲区教训

### 事故
生产首次登录（全新空库）→ 文档列表空态页三按钮（新建空白文档 / 导入文档 / 从模板创建）点击全部无反应。

### 根因（代码层）
`DocumentListPage.tsx` 在 `docs.length === 0 && !loading` 时提前 `return <EmptyState>`，而 EmptyState 三按钮的 handler 引用（新建标题输入框 `newTitleRef`、`<ImportModal>`、`<TemplateModal>`）全部渲染在下方"非空"主分支 —— 空态下未挂载：新建 `focus()` 到 null、导入/模板仅置 state 但弹窗不出现。修复 commit `a2c0fbe`。

### 根因（审计层）—— 本次教训
M7 UI 审计基于**本地开发库（有存量文档）**执行，`DocumentListPage` 走非空分支，**空态分支从未被渲染、从未被点击验证** → 审计盲区。

### 审计方法论补强（后续审计强制项）
1. **空态/边界态必须实测**：全新空库首屏（零文档、零模板、零数据）的所有入口按钮逐一真实点击，验证可达预期结果（创建/弹窗/跳转）。
2. **审计环境必须含"空库"态**：不能用仅含存量数据的库做唯一审计依据。
3. **组件 handler 依赖检查**：提前 `return` 的分支，其按钮 handler 引用的 ref/Modal 必须同分支可见，或走不依赖未挂载 DOM 的路径（直接调 API/导航）。
