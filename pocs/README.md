# PoCs 目录说明

本目录包含三项关键技术验证原型（Proof of Concept）。

## 运行方式

```bash
# 进入各子目录
cd pocs/crdt-test && npx tsx crdt-test.ts
cd pocs/layout-test && npx tsx layout-test.ts
cd pocs/visio-parse-poc && npx tsx visio-parse-poc.ts
```

## 依赖

```bash
# CRDT 测试
npm install yjs y-webrtc

# 布局测试
npm install elkjs @dagrejs/dagre

# Visio 解析
npm install adm-zip fast-xml-parser
```

## 各 PoC 状态

| PoC | 状态 | 说明 |
|-----|------|------|
| CRDT 测试 | ✅ 逻辑完成 | 性能数据为模拟值，接入真实 Yjs 后验证 |
| 自动布局 | ✅ 逻辑完成 | 需接入 elkjs/dagre 获取真实布局结果 |
| Visio 解析 | ✅ 逻辑完成 | 需引入 adm-zip 解压 .vsdx，fast-xml-parser 解析 XML |
