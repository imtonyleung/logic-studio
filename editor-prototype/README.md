# Logic Studio Editor Prototype

最小可运行前端编辑器原型，验证核心交互能力。

## 技术栈

- React 18 + TypeScript
- Vite 5（构建工具）
- React Flow 11（画布渲染引擎）

## 已实现功能

| 功能 | 状态 |
|------|------|
| 画布渲染（节点/连线/缩放/平移） | ✅ |
| 左侧形状库拖拽添加节点 | ✅ |
| 节点选中、移动、删除（Delete/Backspace） | ✅ |
| 连线交互（拖拽连接端口） | ✅ |
| 右侧属性面板（标签/填充色/边框色/字号/字重/对齐） | ✅ |
| 撤销/重做（Ctrl+Z / Ctrl+Y） | ✅ |
| 导出 .lsd 文件 | ✅ |
| 迷你地图 + 缩放控件 | ✅ |

## 运行方式

```bash
cd editor-prototype
npm install
npm run dev
```

打开 http://localhost:5173

## 目录结构

```
src/
├── types/flowchart.ts      # 类型定义（与 schema/ 保持同步的子集）
├── Editor.tsx              # 主编辑器组件
├── ShapePanel.tsx          # 左侧形状库面板
├── PropertyPanel.tsx       # 右侧属性面板
├── Toolbar.tsx             # 顶部工具栏
├── hooks/useUndoRedo.ts    # 撤销/重做命令模式
└── main.tsx                # 入口
```

## 下一步扩展方向

1. **BPMN/UML 专用节点** — 扩展 BaseNode 渲染器，支持 swimlane、lifeseline 等
2. **自动布局** — 接入 elkjs，在 Toolbar 中添加「自动排列」按钮
3. **插件系统骨架** — 定义 Plugin SDK 接口，加载外部 JS bundle
4. **协作接入** — 集成 Yjs Provider，将 undo/redo 替换为 CRDT 操作
5. **代码模式** — 添加 CodeMirror 6 实例，实时同步左侧 JSON / 右侧画布
