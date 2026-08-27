# Logic Studio（思图）

## 项目状态
- **当前阶段**: M0-M2 完成，进入 M3 双模式编辑开发
- **最后更新**: 2026-08-27
- **版本**: v0.1.2

---

## 目录结构

```
流程图软件设计/
├── 流程图软件对比分析.md          # 同类产品功能对比
├── 流程图软件功能列表_V3_20160825.md  # V3.5 功能列表（定稿）
├── 流程图软件功能需求_V2_20160825.md  # V2 需求规格
├── 流程图软件功能需求.md          # 原始需求
├── 流程图软件技术架构_V1_20160825.md  # V1 技术架构
├── 文档审核报告_V3.2_20160825.md    # V3.2 审核报告
├── handover_流程图软件_20260825.md    # 交接文档
├── CHANGELOG.md                  # 版本历史
│
├── docs/                         # 方案与计划（17 份专项方案 + 审计清单 + 建设计划）
│   ├── system-feature-audit-v1.md   # 功能审计清单 V1.3（已定稿确认，158 项）
│   ├── system-build-plan-v1.md      # 系统建设计划 V1（12 里程碑路线图）
│   ├── chart-drawing-standards-v2.md # 4+1 图表绘制规范库
│   ├── collaboration-lock-v1.md      # 协作排他锁方案（Redis）
│   └── ...                           # 其余专项方案
│
├── schema/                       # 数据 Schema 层
│   ├── lsd-schema-v1.0.json         # JSON Schema
│   ├── lsd-schema-v1.0.ts           # TypeScript 类型
│   ├── lsd-schema-v1.md        # 设计说明
│   └── database-ddl-v1.0.sql        # 数据库 DDL
│
├── openapi/                      # API 规格
│   ├── openapi.yaml               # 主规范
│   └── openapi-components.yaml    # 组件定义
│
├── editor-prototype/             # 前端编辑器（M1+M2 完成）
│   ├── src/
│   │   ├── components/           # 侧边栏、属性面板、导航控件
│   │   ├── commands/             # 命令模式（CommandHistory + Undo/Redo）
│   │   ├── render/               # 渲染引擎（SVG + Canvas + 布局算法）
│   │   ├── model/                # 文档模型 + 校验器 + 渲染自检
│   │   └── bridge/               # 视图桥接（React Flow ↔ .lsd）
│   ├── vitest.config.ts          # 测试配置
│   └── package.json
│
├── pocs/                         # 技术 PoC
│   ├── crdt-test/                # 协作编辑性能测试
│   ├── layout-test/              # 自动布局算法对比
│   └── visio-parse-poc/          # Visio 解析验证
│
└── examples/                     # 演示文件
    ├── html-export-demo.html       # 交互式 演示
    ├── readme_html_export.md       # 使用说明
    └── visio-import/               # Visio 导入 + 交互式查看器
        ├── viewer.html            # Archify 级自包含查看器（搜索/追踪/路径/对比/故事/导出）
        └── *.lsd                  # 转换生成的流程数据（.vsdx → .lsd 转换见 pocs/visio-parse-poc/）
```

---

## 快速开始

### 运行编辑器原型
```bash
cd editor-prototype
npm install
npm run dev
```

### 查看数据库 Schema
```bash
# PostgreSQL 16
psql -f schema/database-ddl-v1.0.sql
```

---

## 核心设计决策

1. **Schema 优先**: JSON Schema + TypeScript + SQL 三端同步
2. **协作引擎**: Redis 排他锁（单图单编辑者，多人可看）；多人可编辑、禁止同时编辑
3. **布局算法**: elkjs（复杂图）+ dagre（简单图）
4. **扩展性**: 插件系统 + AI 能力分层设计（BYOK，OpenAI 兼容接口）

---

## 关联项目

- [流程智绘 FlowCraft](https://www.flowcraft.cn)
- [ProcessOn](https://www.processon.com)
- [Draw.io / diagrams.net](https://app.diagrams.net)
- [腾讯文档流程图](https://docs.qq.com)

---

---

## 里程碑进度

| 里程碑 | 状态 | 完成日期 |
|--------|------|----------|
| M0 工程基座 | ✅ 完成 | 2026-08-27 |
| M1 文档模型与编辑器内核 | ✅ 完成 | 2026-08-26 |
| M2 图类型语义与校验 | ✅ 完成 | 2026-08-27 |
| M3 双模式编辑 | 🔜 待开发 | - |
| M4 查看器交互 | 🔜 待开发 | - |
| M5 后端服务层 | 🟡 骨架完成 | 2026-08-25 |
| M6 协作与版本 | 🔜 待开发 | - |
| M7 导出与交付 | 🔜 待开发 | - |
| M8 导入与格式兼容 | 🔜 待开发 | - |
| M9 AI 能力 | 🔜 待开发 | - |
| M10-M12 安全/部署/打磨 | 🔜 待开发 | - |

---

*最后更新: 2026-08-27*
