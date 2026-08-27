# 监控指标与告警阈值 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、监控架构

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  Prometheus      │────▶│  Grafana         │────▶│  Alertmanager    │
│  （数据采集）     │     │  （可视化面板）   │     │  （告警路由）     │
└──────────────────┘     └──────────────────┘     └────────┬─────────┘
         ▲                                                         │
         │                                                         ▼
┌──────────────────────────────────────────────────────────────┐
│  服务节点                                                      │
│  - Node.js 后端（/metrics 端点）                               │
│  - PostgreSQL（postgres_exporter）                             │
│  - Redis（redis_exporter）                                     │
│  - Electron 桌面客户端（Sentry 上报）                           │
└──────────────────────────────────────────────────────────────┘
```

---

## 二、核心指标定义

### 2.1 后端服务指标

| 指标名称 | 类型 | 描述 | 采集方式 |
|---------|------|------|---------|
| `http_requests_total` | Counter | HTTP 请求总数，按方法+路径+状态码标签 | Prometheus client |
| `http_request_duration_seconds` | Histogram | 请求耗时分布 | Prometheus client |
| `http_request_duration_seconds_bucket` | Histogram | 各桶分布，用于计算 P95/P99 | 同上 |
| `active_connections` | Gauge | 当前活跃 WebSocket 连接数 | 自定义 |
| `collaboration_updates_total` | Counter | 协作变更事件总数 | 自定义 |
| `ai_api_calls_total` | Counter | AI 调用次数，按提供商+模型+结果标签 | 自定义 |
| `ai_api_latency_seconds` | Histogram | AI 调用耗时 | 自定义 |
| `export_duration_seconds` | Histogram | 导出操作耗时 | 自定义 |
| `import_duration_seconds` | Histogram | 导入操作耗时 | 自定义 |

### 2.2 数据库指标（PostgreSQL）

| 指标名称 | 类型 | 描述 | 采集方式 |
|---------|------|------|---------|
| `pg_stat_activity_count` | Gauge | 当前活跃连接数 | postgres_exporter |
| `pg_locks_count` | Gauge | 当前锁数量 | postgres_exporter |
| `pg_replication_lag_seconds` | Gauge | 主从延迟（如有） | postgres_exporter |
| `pg_stat_database_blks_hit_ratio` | Gauge | 缓存命中率 | postgres_exporter |
| `pg_long_running_queries_seconds` | Gauge | 最长查询执行时间 | postgres_exporter |

### 2.3 协作指标

| 指标名称 | 类型 | 描述 | 采集方式 |
|---------|------|------|---------|
| `ws_connected_users` | Gauge | 当前在线用户数 | 自定义 |
| `ws_connected_docs` | Gauge | 当前有协作的文档数 | 自定义 |
| `ws_messages_per_second` | Gauge | 消息吞吐率 | 自定义 |
| `ws_sync_lag_seconds` | Gauge | 同步延迟（发布→订阅） | 自定义 |
| `ws_offline_merge_total` | Counter | 离线合并次数 | 自定义 |

### 2.4 前端指标（Sentry）

| 指标名称 | 类型 | 描述 |
|---------|------|------|
| `frontend_errors_total` | Counter | 前端 JS 错误总数 |
| `frontend_api_errors_total` | Counter | 前端接收到的 API 错误 |
| `frontend_long_tasks` | Gauge | 主线程长任务（>50ms）次数 |
| `frontend_crash_report` | Event | 桌面客户端崩溃报告（Sentry） |

---

## 三、告警阈值定义

### 3.1 后端服务告警

| 告警名称 | 条件 | 级别 | 通知渠道 | 响应要求 |
|---------|------|------|---------|---------|
| **API 响应慢** | P99 延迟 > 3s，持续 5min | 🟡 警告 | Slack/飞书 | 2h 内响应 |
| **API 错误率升高** | 5xx 比例 > 1%，持续 5min | 🔴 严重 | Slack/飞书 + PagerDuty | 15min 内响应 |
| **服务不可用** | HTTP 200 返回为 0，持续 1min | 🔴 严重 | Slack/飞书 + PagerDuty + 电话 | 立即响应 |
| **AI 调用失败率高** | AI API 错误率 > 10%，持续 5min | 🟡 警告 | Slack/飞书 | 2h 内响应 |
| **导出超时率升高** | 导出请求超时 > 5%，持续 10min | 🟡 警告 | Slack/飞书 | 4h 内响应 |

### 3.2 数据库告警

| 告警名称 | 条件 | 级别 | 通知渠道 | 响应要求 |
|---------|------|------|---------|---------|
| **连接池耗尽** | 活跃连接 > 阈值 × 0.9，持续 2min | 🔴 严重 | Slack/飞书 + PagerDuty | 立即响应 |
| **缓存命中率下降** | blks_hit_ratio < 90%，持续 10min | 🟡 警告 | Slack/飞书 | 4h 内响应 |
| **慢查询堆积** | 超过 10s 的查询 > 5 条，持续 5min | 🟡 警告 | Slack/飞书 | 2h 内响应 |
| **磁盘空间不足** | 磁盘使用率 > 85% | 🟠 预警 | Slack/飞书 | 24h 内处理 |

### 3.3 协作告警

| 告警名称 | 条件 | 级别 | 通知渠道 | 响应要求 |
|---------|------|------|---------|---------|
| **WebSocket 连接异常** | 连接数突降 > 50%，持续 1min | 🔴 严重 | Slack/飞书 + PagerDuty | 立即响应 |
| **同步延迟过高** | 消息同步延迟 > 2s，持续 5min | 🟡 警告 | Slack/飞书 | 1h 内响应 |
| **离线合并失败率升高** | 合并失败 > 5%，持续 10min | 🟡 警告 | Slack/飞书 | 4h 内响应 |

### 3.4 前端/客户端告警

| 告警名称 | 条件 | 级别 | 通知渠道 | 响应要求 |
|---------|------|------|---------|---------|
| **前端错误率升高** | JS 错误率 > 2%，持续 10min | 🟡 警告 | Sentry + Slack | 24h 内响应 |
| **桌面客户端崩溃** | 崩溃报告日增 > 10 条 | 🔴 严重 | Sentry + Slack + PagerDuty | 立即响应 |

---

## 四、Grafana 面板规划

| 面板名称 | 展示内容 |
|---------|---------|
| **概览 Dashboard** | QPS、错误率、P99 延迟、在线用户数、协作活跃度 |
| **API 性能 Dashboard** | 各接口耗时分布、错误分类、慢查询 Top10 |
| **数据库 Dashboard** | 连接数、缓存命中率、磁盘 I/O、锁等待 |
| **协作实时 Dashboard** | 在线用户分布、WebSocket 消息吞吐、同步延迟 |
| **AI 调用 Dashboard** | 调用量、延迟、失败原因分布、Token 消耗估算 |
| **前端错误 Dashboard** | 错误类型分布、浏览器/OS 分布、最新错误列表 |

---

## 五、SLO 定义

| SLO 名称 | 目标值 | 衡量周期 | 告警触发条件 |
|---------|--------|---------|-------------|
| API 可用性 | ≥ 99.9% | 月度 | 月度可用性 < 99.9% |
| 协作编辑延迟 | P99 ≤ 200ms | 小时级 | 连续 5 分钟 P99 > 500ms |
| 文档加载时间 | P99 ≤ 2s | 小时级 | 连续 10 分钟 P99 > 3s |
| 导出成功率 | ≥ 99.5% | 小时级 | 小时级失败率 > 0.5% |
| 协作实时性 | P99 ≤ 500ms | 小时级 | 连续 5 分钟 P99 > 1s |

---

## 六、日志规范

```typescript
// 结构化日志格式（JSON）
interface ServiceLog {
  timestamp: string;           // ISO 8601
  level: 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
  service: string;             // 服务名（frontend / backend / desktop）
  traceId: string;             // 请求追踪 ID（用于关联日志链）
  userId?: string;             // 用户 ID（可选，隐私脱敏）
  message: string;
  meta?: Record<string, any>;  // 业务相关字段
}
```

**日志采集**：Promtail 采集 → Loki 存储 → Grafana 可视化，与 Prometheus 指标关联展示。

---

*告警阈值可根据实际运行数据动态调整，建议上线后首月每天回顾并优化。*
