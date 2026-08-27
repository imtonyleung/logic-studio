# 搜索实现方案 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、需求分析

系统搜索涉及两类对象：

| 对象 | 搜索内容 | 数据量预估 |
|------|---------|-----------|
| 文档 | 文档标题、描述、标签、节点标签文本 | 万级 |
| 内容 | 节点 label、连线 label、页面备注 | 百万级字符 |

搜索场景：
1. **用户搜索自己的文档列表**（列表页搜索框）
2. **文档内搜索节点**（编辑器内的 Cmd+F）

---

## 二、推荐方案：PostgreSQL tsvector（首选）

### 2.1 理由

- 与现有 PostgreSQL 技术栈一致，无需引入额外依赖
- 万级文档量 + 百万级字符内容，tsvector 完全胜任
- 支持中文分词（配合 `zhparser` 扩展）
- 与 JSONB 查询天然兼容，可直接对 `.lsd` 节点文本索引

### 2.2 架构设计

```
┌──────────────────────────────────────────────┐
│  用户输入搜索词                               │
└──────────────────┬───────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────┐
│  API 层：POST /api/v1/search                 │
│  - 文档搜索：query + type=document           │
│  - 内容搜索：query + type=content + docId    │
└──────────────────┬───────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────┐
│  数据库层：tsvector 全文检索                  │
│  - 文档表：title + description + tags        │
│  - 内容索引：节点 label（从 JSONB 提取）     │
└──────────────────┬───────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────┐
│  结果：文档列表 / 节点 ID 列表 + 高亮片段    │
└──────────────────────────────────────────────┘
```

### 2.3 DDL 关键定义

```sql
-- 文档表增加搜索向量列
ALTER TABLE documents
ADD COLUMN search_vector tsvector
GENERATED ALWAYS AS (
  to_tsvector('simple',
    coalesce(title, '') || ' ' ||
    coalesce(description, '') || ' ' ||
    string_agg(tag, ' ') FROM jsonb_array_elements_text(tags)
  )
) STORED;

-- 创建 GIN 索引
CREATE INDEX idx_documents_search ON documents USING gin(search_vector);

-- 内容搜索索引（从 JSONB 提取所有节点 label）
-- 方案：在应用层定期重建，不存物理列
-- 使用 jsonb_path_query 动态提取
```

### 2.4 中文分词（可选增强）

```sql
-- 安装 zhparser 扩展（PostgreSQL 16）
CREATE EXTENSION zhparser;

ALTER TEXT SEARCH CONFIGURATION simple_zh (COPY = pg_catalog.simple);
ALTER TEXT SEARCH CONFIGURATION simple_zh
  ADD MAPPING FOR asciiword, word, numword WITH zhparser;

-- 将搜索配置从 simple 改为 simple_zh
ALTER TABLE documents
ALTER COLUMN search_vector SET STORAGE extended;
```

若 zhparser 引入复杂度过高，可先用 `simple` 配置（按空格分词），后续按需升级。

---

## 三、备选方案对比

| 方案 | 优点 | 缺点 | 适用场景 |
|------|------|------|---------|
| **PostgreSQL tsvector** ✅ | 零额外依赖、与现有栈一致、中文支持 | 复杂语义搜索弱 | 关键词匹配（推荐） |
| PostgreSQL `ILIKE` + `LIKE %...%` | 实现简单 | 性能差，无法处理大规模数据 | 仅适合极小规模 |
| Elasticsearch | 语义搜索、模糊匹配强大 | 额外运维成本、资源消耗大 | 亿级文档量时才考虑 |
| Meilisearch | 轻量、开箱即用、模糊搜索好 | 额外服务依赖 | 中等规模、需要更好体验时 |
| pgvector 语义搜索 | 支持语义相似度 | 仅适用于 AI 生成内容的搜索 | 未来增强方向 |

---

## 四、文档内搜索（编辑器 Cmd+F）

文档内搜索不涉及数据库，纯前端实现：

```typescript
// 前端：从当前文档的 nodes 中提取所有 label 进行过滤
function searchNodesInDocument(doc: LsdDocument, query: string): SearchResults {
  const results: NodeMatch[] = [];
  const lowerQuery = query.toLowerCase();

  for (const page of doc.pages) {
    for (const node of page.nodes) {
      if (node.label.toLowerCase().includes(lowerQuery)) {
        results.push({ nodeId: node.id, pageId: page.id, highlight: node.label });
      }
    }
    // 也搜索连线 label
    for (const edge of page.edges) {
      if (edge.label?.toLowerCase().includes(lowerQuery)) {
        results.push({ edgeId: edge.id, pageId: page.id, highlight: edge.label });
      }
    }
  }

  return { matches: results, total: results.length };
}
```

---

## 五、搜索 API 规格

```typescript
// 文档搜索
interface SearchDocumentsRequest {
  query: string;           // 搜索关键词
  type: 'document';
  page?: number;           // 分页，默认 1
  pageSize?: number;       // 每页数量，默认 20，最大 100
  filter?: {
    visibility?: 'private' | 'public' | 'team';
    tags?: string[];
    createdAtFrom?: string;
    createdAtTo?: string;
  };
}

interface SearchDocumentsResponse {
  items: SearchDocumentItem[];
  total: number;
  suggestion?: string;     // 拼写纠正建议（如"你是不是要找：xxx"）
}

interface SearchDocumentItem {
  id: string;
  name: string;
  description?: string;
  tags: string[];
  lastModifiedAt: string;
  visibility: string;
  highlight: {             // 匹配到的关键词高亮位置
    title?: { start: number; end: number };
    description?: { start: number; end: number };
  };
}
```

---

## 六、性能预算

| 指标 | 目标值 |
|------|--------|
| 文档搜索响应时间（P99） | ≤ 300ms |
| 文档内搜索响应时间 | ≤ 50ms（纯前端） |
| tsvector 索引构建时间（万级文档） | ≤ 10s |

---

## 七、未来扩展

当搜索需求升级时，可按以下路径演进：

```
PostgreSQL tsvector（当前）
       ↓
Meilisearch（中间，更好的搜索体验）
       ↓
Elasticsearch + pgvector（终极，语义搜索 + 模糊匹配）
```

每层升级均为可选，现有功能不受影响。

---

*推荐优先实现 PostgreSQL tsvector 方案，满足当前及中长期需求后再评估是否需要升级。*
