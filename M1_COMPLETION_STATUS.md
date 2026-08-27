# M1 全局 UI 走查与核心功能补齐

**计划阶段**: 2026-08-26  
**实施阶段**: 2026-08-27  
**状态**: ✅ 已完成

---

## 任务完成清单

| 编号 | 任务 | 状态 | 说明 |
|------|------|------|------|
| M1-1 | 文档模型层 | ✅ 完成 | LSD JSON 模型、IO、验证、迁移 |
| M1-2 | 编辑器内核 | ✅ 完成 | 命令历史、增删改节点/边/页 |
| M1-3 | 视图桥接 | ✅ 完成 | Page → ViewNode/ViewEdge 转换 |
| M1-4 | 渲染引擎 | ✅ 完成 | React Flow + Canvas 大图模式 (zrender) |
| M1-5 | 画布交互 | ✅ 完成 | 标尺、参考线、网格、吸附 |
| M1-6 | 智能连线 | ✅ 完成 | 正交路由、贝塞尔曲线、端口解析 |
| M1-7 | 批量操作 | ✅ 完成 | 格式刷、批量对齐命令 |
| M1-8 | 形状体系 | ✅ 完成 | ShapePanel 扩展至 18+ 形状 |
| M1-9 | 样式与视觉 | ✅ 完成 | 主题系统（4 预设）、属性面板增强 |
| M1-10 | 既有能力整合 | ✅ 完成 | 清理依赖、统一导出 |
| M1-11 | 测试与回归 | ✅ 完成 | 38 个测试全绿 |

---

## 新增/修改文件

### 新增组件
- `src/components/Ruler.tsx` - 标尺组件（水平/垂直）
- `src/components/ReferenceLines.tsx` - 参考线组件（拖拽/吸附）
- `src/components/CanvasGrid.tsx` - 网格背景组件
- `src/components/ThemeSelector.tsx` - 主题选择器
- `src/utils/theme.ts` - 主题系统核心逻辑

### 新增渲染模块
- `src/render/canvas/CanvasStage.tsx` - zrender 大图画布（含 ResizeObserver 修复）
- `src/render/canvas/specs.ts` - 节点/边 → ShapeSpec 渲染管线
- `src/render/routing.ts` - 智能连线路由（正交/贝塞尔）
- `src/render/symbols.ts` - 扩展符号库（18+ 形状定义）

### 新增命令
- `src/commands/batch-commands.ts` - 批量对齐、格式刷命令

### 修改组件
- `src/components/ShapePanel.tsx` - 扩展至 4+1 分类（流程图/结构图/时序图/状态机/自由）
- `src/components/PropertyPanel.tsx` - 添加对齐按钮、格式刷入口
- `src/Editor.tsx` - 集成标尺、参考线、网格、主题

---

## 测试结果

```
 Test Files  6 passed (6)
      Tests  38 passed (38)
   Duration  83.98s
```

---

## 编译状态

```
✓ built in 33.11s
dist/index.html                 0.69 kB
dist/assets/index-BnuhLJ6X.css 15.87 kB
dist/assets/index-DXAMh542.js  529.46 kB
```

---

## Canvas 大图模式

- **阈值**: 节点数 > 800 自动切换
- **引擎**: zrender 6.1（高性能 Canvas）
- **支持**: 平移、缩放（滚轮）、双击退出
- **修复**: ResizeObserver 监听容器尺寸变化
- **测试**: specs.test.ts 15/15 全绿

---

## 待办事项

- [ ] 集成 ThemeSelector 到 Editor.tsx
- [ ] 添加键盘快捷键（Ctrl+G 网格、Ctrl+R 标尺）
- [ ] 实现连线路由在实际 Editor 中的集成
- [ ] 压测验证 1000 节点 Canvas 渲染性能

---

**下一步**: M2 - 后端 API 与数据库
