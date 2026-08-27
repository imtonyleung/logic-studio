# 测试策略 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、测试分层架构

```
┌──────────────────────────────────────────────┐
│              E2E 测试（Cypress/Playwright）   │  ← 核心用户路径
├──────────────────────────────────────────────┤
│           集成测试（Vitest + Testcontainers） │  ← 跨模块交互
├──────────────────────────────────────────────┤
│              单元测试（Vitest）               │  ← 业务逻辑
└──────────────────────────────────────────────┘
```

---

## 二、单元测试

**框架**：Vitest（与 Vite 原生集成）
**覆盖目标**：核心业务逻辑，覆盖率 ≥ 80%

### 2.1 测试范围

| 模块 | 测试内容 |
|------|---------|
| 编辑器内核 | 命令模式（execute/undo/redo）、选区计算、吸附对齐逻辑 |
| CRDT 协作 | Yjs 文档同步、离线合并、冲突解决 |
| 布局引擎 | elkjs/dagre 布局结果验证、布局参数有效性 |
| 导出模块 | HTML 单文件生成、SVG/PNG 导出、Docx/PPTX 生成 |
| AI 适配层 | Token 验证、请求构造、响应解析、错误分类 |
| Schema 校验 | `.lsd` 文件解析、版本迁移、字段合法性 |

### 2.2 示例结构

```typescript
// tests/unit/editor/command.test.ts
import { describe, it, expect, vi } from 'vitest';
import { CommandStack } from '@/editor/command';

describe('CommandStack', () => {
  it('should undo the last command', () => {
    const stack = new CommandStack();
    const cmd = { execute: vi.fn(), undo: vi.fn() };
    stack.push(cmd);
    stack.undo();
    expect(cmd.undo).toHaveBeenCalledOnce();
  });

  it('should block redo after a new command is pushed', () => {
    const stack = new CommandStack();
    stack.push({ execute: vi.fn(), undo: vi.fn() });
    stack.push({ execute: vi.fn(), undo: vi.fn() });
    stack.undo();
    stack.push({ execute: vi.fn(), undo: vi.fn() });
    expect(stack.canRedo).toBe(false);
  });
});
```

---

## 三、集成测试

**框架**：Vitest + `testcontainers`（PostgreSQL/Redis 容器化）
**覆盖目标**：跨模块接口行为，覆盖率 ≥ 70%

### 3.1 测试范围

| 模块组合 | 测试场景 |
|---------|---------|
| API + DB | 文档 CRUD、权限校验、分页查询 |
| 协作 + DB | 多人同时编辑同一文档、离线合并后的状态一致性 |
| AI + API | LLM 调用链路完整性、降级路径触发 |
| 导入 + 编辑器 | vsdx/xlsx/pdf 导入后节点映射正确性 |
| 导出 + 文件系统 | 单文件 HTML 打开后内容完整、无报错 |

### 3.2 数据库测试容器

```typescript
// tests/integration/setup.ts
import { GenericContainer } from 'testcontainers';

let postgres: GenericContainer;
let redis: GenericContainer;

export async function startTestServices() {
  postgres = await new GenericContainer('postgres:16')
    .withExposedPorts(5432)
    .withEnvironment({ POSTGRES_PASSWORD: 'test' })
    .start();

  redis = await new GenericContainer('redis:7')
    .withExposedPorts(6379)
    .start();

  return {
    dbUrl: `postgresql://postgres:test@localhost:${postgres.getPort()}/logicstudio_test`,
    redisUrl: `redis://localhost:${redis.getPort()}`,
  };
}
```

---

## 四、E2E 测试

**框架**：Cypress（组件测试）+ Playwright（浏览器端到端）
**覆盖目标**：核心用户路径，不追求全量覆盖

### 4.1 核心路径（必须覆盖）

| 编号 | 路径 | 关键步骤 |
|------|------|---------|
| E1 | 创建 → 编辑 → 保存 → 导出 | 新建空白文档，添加3个节点+2条连线，导出 PNG |
| E2 | 协作编辑 | 两个浏览器实例打开同一文档，互相实时同步节点移动 |
| E3 | 导入 vsdx | 上传 `.vsdx` 文件，验证节点和连线正确映射 |
| E4 | 交互式 HTML 导出 | 导出单文件 HTML，本地双击打开，验证可折叠/搜索/缩放 |
| E5 | AI 辅助生成 | 输入自然语言描述，验证生成的流程图结构合理 |
| E6 | 本地文件模式 | 保存为 `.lsd` 文件，导入后内容完整 |
| E7 | 权限变更 | 移除协作者后，其操作立即失效，文档内容不受影响 |

### 4.2 测试示例（Cypress）

```typescript
// cypress/e2e/core-paths/e1-create-save-export.cy.ts
describe('E1: 创建→编辑→保存→导出', () => {
  it('应能创建文档、添加节点连线并导出PNG', () => {
    cy.visit('/editor');
    cy.get('[data-testid="new-doc-btn"]').click();
    cy.get('[data-testid="node-rect"]').click().drag('#canvas', 200, 150);
    cy.get('[data-testid="node-round"]').click().drag('#canvas', 400, 150);
    cy.get('[data-testid="edge-tool"]').click();
    cy.get('#canvas').find('[data-node-id="node-1"]').click().wait(100);
    cy.get('#canvas').find('[data-node-id="node-2"]').click();
    cy.get('[data-testid="export-png"]').click();
    // 验证导出文件已生成
    cy.task('verifyFileDownloaded');
  });
});
```

---

## 五、协作测试（专项）

协作是最大风险点，需要专项测试策略：

### 5.1 并发编辑测试

使用 `y-websocket` + 多客户端模拟：

```typescript
// 模拟 3 个用户同时编辑同一文档
const clients = Array.from({ length: 3 }, () => {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(wsUrl, 'doc-abc', doc);
  return { doc, provider };
});

// 各客户端独立操作
clients[0].doc.getText('content').insert(0, 'A');
clients[1].doc.getText('content').insert(0, 'B');
clients[2].doc.getText('content').insert(0, 'C');

// 等待同步后验证 CRDT 合并结果确定性
await waitForSync(clients);
const result = clients[0].doc.getText('content').toString();
expect(['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'].includes(result)).toBe(true);
```

### 5.2 离线合并测试

```typescript
// 离线编辑 → 恢复连接 → 验证合并
const client1 = createClient('doc-abc');
const client2 = createClient('doc-abc');

// client1 离线编辑
client1.offline();
client1.editNode('node-1', { x: 500, y: 500 });

// client2 在线编辑
client2.editNode('node-2', { label: '修改后的标签' });

// client1 恢复连接
client1.online();
await client1.sync();

// 验证：双方的编辑均保留，无冲突丢失
expect(client2.doc.getNode('node-1').x).toBe(500);
expect(client1.doc.getNode('node-2').label).toBe('修改后的标签');
```

---

## 六、性能测试

**工具**：k6（后端负载）+ Chrome DevTools（前端渲染）

| 指标 | 目标值 |
|------|--------|
| 画布渲染 1000+ 节点首屏时间 | ≤ 2s |
| 协作编辑延迟（RTT 内） | ≤ 200ms |
| API 响应 P99 | ≤ 500ms（简单查询），≤ 3s（AI 调用） |
| 同一文档并发用户数 | ≥ 50 |
| 单文件 HTML 导出大小 | ≤ 5MB |

---

## 七、测试覆盖率目标

| 层级 | 目标 |
|------|------|
| 单元测试 | ≥ 80% 行覆盖率 |
| 集成测试 | ≥ 70% 行覆盖率 |
| E2E 测试 | 核心路径 E1-E7 100% 覆盖 |
| 协作专项 | 所有并发/离线场景全覆盖 |

---

*测试策略随迭代推进持续更新，每个里程碑交付前需通过对应层级测试。*
