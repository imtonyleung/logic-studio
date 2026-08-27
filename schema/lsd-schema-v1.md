# `.lsd` Schema 版本演进策略

> 版本：v1.0
> 更新日期：2026-08-25
> 状态：已确认

---

## 一、Schema 定位

`.lsd` 是流程图的单文件数据格式，本质为一份结构化的 JSON 文档。
Schema 约束其合法结构，同时承担以下职责：
- **互操作性**：不同版本客户端可读取历史文档
- **演进可控**：新增字段不影响旧版解析
- **迁移可逆**：升级/降级均有明确路径

---

## 二、版本字段设计

每个 `.lsd` 文件顶层包含 `schemaVersion` 字段：

```json
{
  "schemaVersion": "1.0",
  "meta": { ... },
  "pages": [ ... ],
  "assets": [ ... ]
}
```

### 版本号规范（语义化版本）

| 部分 | 规则 | 含义 |
|------|------|------|
| `MAJOR`（主版本） | 递增时，**不兼容变更** | 旧客户端无法正确渲染/编辑新版文档 |
| `MINOR`（次版本） | 递增时，**新增向后兼容字段** | 旧客户端忽略新增字段仍可正常运行 |
| `PATCH`（补丁版本） | 递增时，**修复描述缺陷** | 行为与上一 PATCH 完全一致 |

---

## 三、兼容性规则

### 3.1 写入方（客户端保存）

| 操作 | 允许 | 规则 |
|------|------|------|
| 新增字段 | ✅ | 必须是可选字段；提供默认值 |
| 修改字段类型 | ❌ | 仅限同类型扩展（如 string 改为 string enum） |
| 删除字段 | ❌ | 标记 `deprecated`，下个 MAJOR 版本才可移除 |
| 重命名字段 | ❌ | 旧名保留，新名并存，迁移后清理 |

### 3.2 读取方（旧客户端打开新文档）

| 场景 | 行为 |
|------|------|
| `schemaVersion` 相同 MAJOR，更高层 MINOR/PATCH | **忽略未知字段**，正常渲染已知结构 |
| `schemaVersion` 更高层 MAJOR | 提示用户"文档格式需升级，请使用最新版客户端"，不提供降级渲染 |
| `schemaVersion` 更低层 MAJOR | 提供迁移工具或引导升级 |

### 3.3 服务端验证

- 服务端存储时**不校验**完整 Schema，仅校验 `schemaVersion` 前缀（MAJOR）
- 解析异常时记录日志，不中断存储
- 导出/分享时携带 `schemaVersion`，供下游客户端判断兼容性

---

## 四、字段废弃流程

当某字段需要移除时，执行以下步骤：

```
阶段一（MAJOR N）：字段标记 deprecated，客户端停止写入，但保持读取
阶段二（MAJOR N+1）：完全移除字段定义，客户端不再支持读取含该字段的文档
```

废弃期间，客户端应在 UI 中隐藏相关功能，并提示用户："某些功能将在下一版本中移除"。

---

## 五、迁移工具

### 5.1 客户端内置迁移

每次保存时，若检测到 `schemaVersion` 低于当前最新：
1. 自动调用对应版本的迁移函数（`migrateFrom_v0.x_to_v1.0`）
2. 填充所有新增字段的默认值
3. 更新 `schemaVersion`
4. 写出新的 `.lsd` 文件

### 5.2 批量迁移 CLI

提供命令行工具，支持：
```bash
lsd-migrate input.lsd --to-version 1.0 --output migrated.lsd
```

用于批量处理历史文档或私有化部署场景。

### 5.3 在线迁移页面

在 Web 版中提供"批量升级文档格式"入口，上传多个 `.lsd` 文件后统一迁移。

---

## 六、v1.0 Schema 结构（当前定义）

```typescript
interface LsdDocument {
  schemaVersion: string;       // "1.0"
  meta: DocumentMeta;          // 文档元信息
  pages: Page[];               // 页面列表
  assets: Asset[];             // 模板/组件库
  versionHistory?: VersionHistory;  // 版本记录（可选，v1.1 引入）
}

interface DocumentMeta {
  id: string;
  name: string;
  description?: string;
  createdAt: string;           // ISO 8601
  updatedAt: string;
  author?: string;
  tags?: string[];
  visibility?: 'private' | 'public' | 'team';
}

interface Page {
  id: string;
  name: string;
  nodes: Node[];
  edges: Edge[];
  groups?: Group[];
  layers?: Layer[];
  viewport?: ViewportState;    // 视图状态（缩放到 x/y 位置）
}

interface Node {
  id: string;
  type: 'rect' | 'roundRect' | 'diamond' | 'hexagon'
      | 'circle' | 'cylinder' | 'page' | 'cloud' | 'database' | 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  style: NodeStyle;
  data?: Record<string, any>;  // 任意扩展数据
  ports?: Port[];              // 连接端口（v1.2 引入）
  children?: string[];         // 子节点 ID 列表（用于折叠/展开）
}

interface Edge {
  id: string;
  from: string;                // 源节点 ID
  to: string;                  // 目标节点 ID
  fromPort?: string;           // 源端口 ID（可选）
  toPort?: string;             // 目标端口 ID（可选）
  label?: string;
  style: EdgeStyle;
  type?: 'default' | 'bpmn' | 'entity' | 'sequence';
  points?: Point[];            // 自定义路径点
}

interface NodeStyle {
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  opacity?: number;
  fontSize?: number;
  fontFamily?: string;
  borderRadius?: number;
  icon?: string;               // 图标名称（iconfont/emoji）
}

interface EdgeStyle {
  strokeColor?: string;
  strokeWidth?: number;
  dashArray?: string;
  arrowhead?: 'none' | 'classic' | 'block' | 'circle';
}

interface Port {
  id: string;
  side: 'top' | 'right' | 'bottom' | 'left';
  x: number;
  y: number;
}

interface Group {
  id: string;
  name: string;
  nodes: string[];             // 所属节点 ID 列表
  style: GroupStyle;
}

interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  nodes: string[];
}

interface Asset {
  id: string;
  type: 'template' | 'component';
  name: string;
  data: Omit<Node, 'id'> & { id?: string };
  preview?: string;            // 缩略图 URL（Base64 或 CDN）
}

interface ViewportState {
  x: number;
  y: number;
  zoom: number;                // 0.1 ~ 5.0
}

interface VersionHistory {
  versions: VersionRecord[];
  currentVersionId: string;
}

interface VersionRecord {
  id: string;
  timestamp: string;
  summary: string;
  schemaVersion: string;
  patch?: string;              // 本次变更的 diff（可选）
}
```

---

## 七、未来版本规划（预留）

| 版本 | 预计新增内容 |
|------|-------------|
| v1.1 | `VersionHistory`（版本记录）、`tags`（标签系统） |
| v1.2 | `Port`（连接端口）、子图嵌套（`groups` 内嵌 `groups`） |
| v1.3 | `Embed`（嵌入外部资源如图片/表格）、公式节点 |
| v2.0 | 引入图查询能力（GraphQL），多语言国际化 |

---

## 八、验证工具

提供 Schema 校验 CLI，用于 CI 集成：

```bash
lsd-validate input.lsd --schema-version 1.0
# 输出：
# ✅ valid
# ⚠️  warning: deprecated field 'oldLayout' found
```

---

*本文档为 `.lsd` 格式的核心设计依据，所有客户端与服务端实现须遵守本规范。*
