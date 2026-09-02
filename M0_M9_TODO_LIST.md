# M0~M9 待办任务清单（按优先级）

> 更新日期: 2026-08-28
> 来源: docs/system-feature-audit-v1.md + M1~M9 完成报告 + GLOBAL_PLAN_M0_M12.md

---

## P0 — 阻塞上线（必须先完成）

### P0-1: 部署配置 ✅ 已完成 (2026-08-27)
- [x] `backend/.env.example` 环境变量模板（全部运行时变量 + 生成命令）
- [x] CORS 配置（`main.ts` 已启用，FRONTEND_URL 白名单控制）
- [x] JWT 密钥强度检查（`HealthCheckService`：启动时校验 ≥32 字符，不足则终止进程）
- [x] MinIO bucket 初始化（docker-compose 健康检查确保服务就绪）
- [x] Docker Compose 生产版（健康检查、depends_on condition、JWT/AI_ENCRYPTION_KEY 占位符）
- [x] 后端多阶段 Dockerfile（builder + runner，最小镜像）
- [x] 前端多阶段 Dockerfile（nginx + SPA fallback）
- [x] nginx.conf（API 反向代理 + WebSocket + 静态资源缓存）
- [x] 部署脚本 `deploy.sh` / `deploy.bat`
- [x] 部署手册 `docs/deployment-v1.md`

### P0-2: M7 导出服务正式化
- [x] PNG 导出（前端：`zrender.getRenderedCanvas()`，已集成进 MenuBar 下拉菜单）
- [x] SVG 导出（前端：从 graphData 生成 SVG 字符串，已集成进 MenuBar 下拉菜单）
- [x] PDF 导出（前端：`window.print()` + `@media print`）
- [x] LSD 导出（后端 API + 前端下载）
- [ ] SVG/PNG 后端 API（可选，当前纯前端方案已足够）
- [ ] **渲染自检流水线（F3）** ← 今日待办：Editor.tsx 接入 auditRender() + F3 快捷键 + 工具栏按钮

### P0-3: M6 协作锁前端对接（✅ 08-29 完成）
- [x] LockService 后端完整实现（Redis TTL 15min acquire/release/extend/heartbeat）
- [x] LockController API 四端点（GET/POST/DELETE/PATCH）
- [x] LockManager.tsx hook 已写好（acquire/release/heartbeat/polling）
- [x] ConflictModal.tsx UI 已实现
- [x] LockBanner.tsx 锁状态横幅已实现
- [x] **Editor.tsx 接入 LockManager**（完整生命周期：acquire→heartbeat→release）
- [x] **冲突回传提示逻辑**（acquire 失败 → ForbiddenException 解析 → ConflictModal）

---

## P1 — 核心用户体验（影响产品可用性）

### P1-1: M1 编辑器内核完善
- [x] 智能对齐算法（1.2.2，网格背景已有）
- [x] 正交连线路由（1.2.3，端口拖拽已有）
- [x] 标尺/参考线 UI（1.2.5，缩放平移已有）
- [x] 属性面板完善：填充/边框/字号（1.4.1）
- [ ] 主题预设整合到编辑器（1.4.2，ThemeSelector 已写好但未接入编辑器 UI）

### P1-2: M3 右键菜单与基础交互
- [ ] 右键上下文菜单（3.1.3）
- [ ] 全局快捷键完善（3.1.4）
- [ ] 切换按钮 UI（3.3.1）
- [ ] 分屏模式（3.3.2）
- [ ] 冲突检测 UI（3.3.3）

### P1-3: M4 Viewer 功能补齐
- [ ] 稳定深链扩展（5.1.4）：支持 `#focus=/#route=/#reach=/#lens=#view=`
- [ ] 语义聚焦面板（5.2.1）
- [ ] 引导视图/图例面板（5.2.5）
- [ ] 演示章节化（5.3.1）：chapters + stops

### P1-4: M2 自动布局正式集成
- [ ] 一键自动排版（2.3.1）：elkjs/dagre PoC 已有，正式集成
- [ ] 规范规则引擎化（泳道/4+1 规范）

---

## P2 — 重要功能（产品竞争力）

### P2-1: M6 版本管理完整实现（✅ 08-31 完成）
- [x] 版本历史面板（6.2.1，VersionHistoryPanel）
- [x] 版本对比 Delta 三视图（6.2.2，computeDelta + 对比入口）
- [x] 回滚恢复（6.2.3，确认弹窗 + 新建回滚版本）
- [x] 版本命名与标签（6.2.4，document_contents label/tags + PATCH meta）
- [x] 操作审计日志（6.2.5，audit_logs 表 + 审计 Tab）
- [x] 实时锁推送（6.3.1，RealtimeGateway WS 广播 + 前端降级轮询）
- [x] **关键修复**：document_contents 版本累积（原 UPDATE 原地更新改 INSERT 新版本 + etag 去重）

### P2-2: M9 AI 路线闭环
- [x] Route A 完整流程：文档理解→AI出图→审核→用户修改（4.1.2~4.1.4）✅ 已实现
- [x] Route B 草图辅助：AI 提示修改（4.2.1~4.2.3）✅ 已实现
- [x] AI 审核面板：画布标注 + diff 对比 + 用户确认（4.1.3）✅ 已实现
- [x] BYOK 设置页：独立 /settings 路由，API Key 配置（4.1.1）✅ 已实现
- [ ] 用量透明 + Token 统计（4.4.2）— 后续迭代
- [ ] 多提供商降级方案（4.4.3）— 后续迭代

### P2-3: M8 导入导出扩展
- [ ] Mermaid/PlantUML 反向转换（8.1.2）
- [ ] Visio 导出（8.1.1）
- [ ] iframe 嵌入支持（8.1.4）

### P2-4: M4 无障碍与国际化
- [ ] 完整无障碍支持（5.1.6）：ARIA、键盘导航、reduced-motion
- [ ] i18n 国际化（5.4.1）：zh-CN 先行

---

## P3 — 锦上添花（后续迭代）

### P3-1: M3 代码模式（大工作量）
- [ ] CodeMirror 6 集成（3.2.1）
- [ ] 双向同步：可视化↔代码（3.2.2）
- [ ] Mermaid/PlantUML 多语言支持

### P3-2: M4 高级探索功能
- [ ] 语义护照完整实现（5.2.4）：含 E5 源码证据
- [ ] 复制 PNG 到剪贴板（5.3.3）

### P3-3: M7 高级导出
- [ ] Word/PPT 导出（7.1.3）
- [ ] 交互式 HTML 导出正式化（7.1.6）

### P3-4: M8 数据驱动
- [ ] Excel/CSV 数据驱动生成图（8.1.3）
- [ ] HTML 反向导入（8.1.5）

---

## 待专项讨论的决策项（阻塞 P0）

| 编号 | 问题 | 影响范围 |
|------|------|---------|
| 7.3.1 | HTML 导出交互标准（高亮/fade 动效） | M7 |
| 泳道规范 | 泳道/子流程折叠语义标准 | M1/M2 |
| 符号库范围 | 是否扩展 Beyond 4+1（BPMN/ITIL/UML） | M1 |
| M3 策略 | 先做视觉完善还是代码模式 | M3 |
| 性能基线 | 5000 节点目标量化 | M1 |
| 部署优先 | Web SaaS vs 桌面 Electron | M11 |

---

## 建议执行顺序

```
第一阶段（上线必需）：
  P0-1 部署配置 → P0-2 导出服务 → P0-3 协作锁
       ↓
第二阶段（体验核心）：
  P1-1 编辑器完善 → P1-2 右键/快捷键 → P1-3 Viewer → P1-4 布局
       ↓
第三阶段（功能补齐）：
  P2-1 版本管理 → P2-2 AI 闭环 → P2-3 导入扩展 → P2-4 无障碍/i18n
       ↓
第四阶段（锦上添花）：
  P3-1 代码模式 → P3-2 语义护照 → P3-3 高级导出 → P3-4 数据驱动
```
