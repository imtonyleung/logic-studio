/**
 * 灌入示例数据（本地演示用，幂等）
 * - 确保 superadmin 存在于 "User" 表
 * - 插入 16 个示例文档（覆盖 4+1 类型：流程图/结构图/时序图/状态机/随手画 × 3 种状态），title 已存在则跳过
 * - 每次运行会把旧 6 种类型迁移到新 4+1 体系（workflow/dataflow→flowchart，architecture→structure，lifecycle→stateMachine）
 *
 * 运行：cd backend && npx ts-node scripts/seed-demo-data.ts
 */
import { Client } from 'pg';
import * as bcrypt from 'bcryptjs';

const dbUrl = process.env.DATABASE_URL || 'postgresql://logicstudio:logicstudio123@localhost:5432/logicstudio';

// ── 节点 / 边 构造器 ───────────────────────────────────────────────────────
type NType = 'rect' | 'roundRect' | 'diamond' | 'hexagon' | 'circle'
  | 'process' | 'decision' | 'terminator' | 'data' | 'cloud' | 'database' | 'actor';

const COLORS = {
  green: '#10B981', blue: '#3B82F6', yellow: '#F59E0B', red: '#EF4444',
  purple: '#8B5CF6', cyan: '#06B6D4', indigo: '#6366F1', pink: '#EC4899',
};

function N(id: string, type: NType, label: string, x: number, y: number, fillColor: string, w = 168, h = 56, radius?: number) {
  return {
    id, type, position: { x, y },
    data: { label, style: { fillColor, strokeColor: '#334155', strokeWidth: 2, fontSize: 13, fontWeight: 'normal' as const, ...(radius !== undefined ? { borderRadius: radius } : {}) } },
    width: w, height: h,
  };
}

function E(id: string, source: string, target: string, label = '') {
  return { id, source, target, label };
}

function G(nodes: unknown[], edges: unknown[]) {
  return { schemaVersion: '1.0.0', nodes, edges, zoom: 1, pan: { x: 0, y: 0 } };
}

// ── 示例文档定义 ────────────────────────────────────────────────────────────
const DOCS: { title: string; description: string; type: string; status: string; daysAgo: number; graphData: any }[] = [
  // 1 登录认证流程
  {
    title: '登录认证流程', description: '账号密码登录、Token 签发与校验的完整流程', type: 'flowchart', status: 'published', daysAgo: 2,
    graphData: G([
      N('n1', 'terminator', '开始', 286, 20, COLORS.green),
      N('n2', 'roundRect', '输入账号密码', 246, 130, COLORS.blue),
      N('n3', 'decision', '账号正确？', 266, 250, COLORS.yellow),
      N('n4', 'process', '签发 Token', 66, 400, COLORS.blue),
      N('n5', 'roundRect', '提示错误', 446, 400, COLORS.red),
      N('n6', 'terminator', '登录成功', 66, 540, COLORS.green),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'),
      E('e3', 'n3', 'n4', '是'), E('e4', 'n3', 'n5', '否'),
      E('e5', 'n4', 'n6'), E('e6', 'n5', 'n2', '重新输入'),
    ]),
  },
  // 2 订单主流程
  {
    title: '订单主流程', description: '下单 → 支付 → 发货 主链路', type: 'flowchart', status: 'published', daysAgo: 5,
    graphData: G([
      N('n1', 'terminator', '开始', 296, 20, COLORS.green),
      N('n2', 'roundRect', '创建订单', 256, 130, COLORS.blue),
      N('n3', 'decision', '支付成功？', 276, 250, COLORS.yellow),
      N('n4', 'roundRect', '通知仓库出库', 56, 400, COLORS.blue),
      N('n5', 'roundRect', '订单取消', 476, 400, COLORS.red),
      N('n6', 'terminator', '发货完成', 56, 540, COLORS.green),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'),
      E('e3', 'n3', 'n4', '是'), E('e4', 'n3', 'n5', '否'),
      E('e5', 'n4', 'n6'),
    ]),
  },
  // 3 报销审批工作流
  {
    title: '报销审批工作流', description: '员工提交 → 主管审批 → 财务打款', type: 'flowchart', status: 'draft', daysAgo: 1,
    graphData: G([
      N('n1', 'actor', '员工提交', 286, 20, COLORS.indigo),
      N('n2', 'roundRect', '部门主管审批', 246, 130, COLORS.blue),
      N('n3', 'decision', '通过？', 266, 250, COLORS.yellow),
      N('n4', 'roundRect', '财务复核打款', 66, 400, COLORS.blue),
      N('n5', 'roundRect', '退回修改', 466, 400, COLORS.red),
      N('n6', 'terminator', '打款完成', 66, 540, COLORS.green),
      N('n7', 'roundRect', '修改后重提', 466, 540, COLORS.pink),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'),
      E('e3', 'n3', 'n4', '通过'), E('e4', 'n3', 'n5', '驳回'),
      E('e5', 'n4', 'n6'), E('e6', 'n5', 'n7'), E('e7', 'n7', 'n2'),
    ]),
  },
  // 4 发布审核流
  {
    title: '发布审核流', description: '内容发布前的多级审核流转', type: 'flowchart', status: 'draft', daysAgo: 3,
    graphData: G([
      N('n1', 'actor', '编辑提交', 286, 20, COLORS.indigo),
      N('n2', 'roundRect', '一审', 246, 130, COLORS.blue),
      N('n3', 'roundRect', '二审', 246, 250, COLORS.blue),
      N('n4', 'decision', '通过？', 266, 370, COLORS.yellow),
      N('n5', 'roundRect', '发布上线', 66, 520, COLORS.green),
      N('n6', 'roundRect', '返回修改', 466, 520, COLORS.red),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'), E('e3', 'n3', 'n4'),
      E('e4', 'n4', 'n5', '通过'), E('e5', 'n4', 'n6', '不通过'),
      E('e6', 'n6', 'n2', '修改后重审'),
    ]),
  },
  // 5 订单服务架构图
  {
    title: '订单服务架构图', description: '订单域服务拆分与依赖关系', type: 'structure', status: 'published', daysAgo: 8,
    graphData: G([
      N('n1', 'actor', '客户端', 286, 20, COLORS.indigo),
      N('n2', 'hexagon', 'API 网关', 266, 140, COLORS.cyan),
      N('n3', 'rect', '订单服务', 60, 300, COLORS.blue),
      N('n4', 'rect', '支付服务', 280, 300, COLORS.blue),
      N('n5', 'rect', '物流服务', 500, 300, COLORS.blue),
      N('n6', 'database', '订单数据库', 60, 460, COLORS.purple),
      N('n7', 'database', '支付数据库', 280, 460, COLORS.purple),
      N('n8', 'database', '物流数据库', 500, 460, COLORS.purple),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'), E('e3', 'n2', 'n4'), E('e4', 'n2', 'n5'),
      E('e5', 'n3', 'n6'), E('e6', 'n4', 'n7'), E('e7', 'n5', 'n8'),
      E('e8', 'n3', 'n4', '异步'), E('e9', 'n4', 'n5', '回调'),
    ]),
  },
  // 6 用户中心架构
  {
    title: '用户中心架构', description: '用户、权限、通知服务拓扑', type: 'structure', status: 'draft', daysAgo: 4,
    graphData: G([
      N('n1', 'actor', 'Web / App', 296, 20, COLORS.indigo),
      N('n2', 'hexagon', '网关', 276, 140, COLORS.cyan),
      N('n3', 'rect', '用户服务', 60, 300, COLORS.blue),
      N('n4', 'rect', '权限服务', 280, 300, COLORS.blue),
      N('n5', 'rect', '通知服务', 500, 300, COLORS.blue),
      N('n6', 'database', '用户库', 140, 460, COLORS.purple),
      N('n7', 'cloud', '邮件 / 短信', 500, 460, COLORS.cyan),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'), E('e3', 'n2', 'n4'), E('e4', 'n2', 'n5'),
      E('e5', 'n3', 'n6'), E('e6', 'n4', 'n6'), E('e7', 'n5', 'n7'),
      E('e8', 'n3', 'n5', '事件'),
    ]),
  },
  // 7 登录鉴权时序
  {
    title: '登录鉴权时序', description: '前端 → 网关 → 认证 → 用户服务的调用序列', type: 'sequence', status: 'published', daysAgo: 6,
    graphData: G([
      N('n1', 'actor', '前端', 20, 30, COLORS.indigo),
      N('n2', 'actor', '网关', 190, 30, COLORS.cyan),
      N('n3', 'actor', '认证服务', 370, 30, COLORS.blue),
      N('n4', 'actor', '用户服务', 560, 30, COLORS.purple),
      N('n5', 'roundRect', '提交账号密码', 20, 160, COLORS.blue),
      N('n6', 'roundRect', '转发认证请求', 190, 240, COLORS.cyan),
      N('n7', 'roundRect', '校验用户信息', 370, 320, COLORS.purple),
      N('n8', 'roundRect', '返回 Token', 20, 420, COLORS.green),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n3'), E('e3', 'n3', 'n4'),
      E('e4', 'n4', 'n3'), E('e5', 'n3', 'n2'), E('e6', 'n2', 'n1'),
    ]),
  },
  // 8 库存扣减时序
  {
    title: '库存扣减时序', description: '下单时库存预占与释放', type: 'sequence', status: 'draft', daysAgo: 2,
    graphData: G([
      N('n1', 'actor', '下单服务', 20, 30, COLORS.blue),
      N('n2', 'actor', '库存服务', 220, 30, COLORS.purple),
      N('n3', 'actor', '支付服务', 440, 30, COLORS.indigo),
      N('n4', 'roundRect', '请求预占库存', 20, 160, COLORS.blue),
      N('n5', 'roundRect', '预占成功', 220, 240, COLORS.purple),
      N('n6', 'roundRect', '支付成功回调', 440, 330, COLORS.indigo),
      N('n7', 'roundRect', '确认扣减 / 超时释放', 220, 430, COLORS.green),
    ], [
      E('e1', 'n1', 'n2'), E('e2', 'n2', 'n1'), E('e3', 'n1', 'n3'),
      E('e4', 'n3', 'n2'), E('e5', 'n2', 'n1'),
    ]),
  },
  // 9 订单域数据流
  {
    title: '订单域数据流', description: '订单域上下游数据流转', type: 'flowchart', status: 'published', daysAgo: 10,
    graphData: G([
      N('n1', 'rect', '下单系统', 20, 30, COLORS.blue),
      N('n2', 'data', '订单事件 Topic', 220, 30, COLORS.pink),
      N('n3', 'rect', '订单服务', 420, 30, COLORS.blue),
      N('n4', 'rect', '支付服务', 60, 200, COLORS.indigo),
      N('n5', 'rect', '库存服务', 240, 200, COLORS.purple),
      N('n6', 'rect', '物流服务', 420, 200, COLORS.cyan),
      N('n7', 'data', '数据仓库', 220, 360, COLORS.pink),
    ], [
      E('e1', 'n1', 'n2', '产生事件'), E('e2', 'n2', 'n3', '消费'),
      E('e3', 'n3', 'n4', '订阅'), E('e4', 'n3', 'n5', '订阅'), E('e5', 'n3', 'n6', '订阅'),
      E('e6', 'n4', 'n7'), E('e7', 'n5', 'n7'), E('e8', 'n6', 'n7'),
    ]),
  },
  // 10 营销活动数据流
  {
    title: '营销活动数据流', description: '活动曝光、点击、转化数据链路', type: 'flowchart', status: 'draft', daysAgo: 1,
    graphData: G([
      N('n1', 'rect', '活动页面', 20, 30, COLORS.blue),
      N('n2', 'data', '埋点 SDK', 220, 30, COLORS.pink),
      N('n3', 'data', '行为 Topic', 420, 30, COLORS.pink),
      N('n4', 'rect', '实时计算', 60, 200, COLORS.indigo),
      N('n5', 'database', '报表库', 280, 200, COLORS.purple),
      N('n6', 'rect', '运营看板', 500, 200, COLORS.cyan),
    ], [
      E('e1', 'n1', 'n2', '上报'), E('e2', 'n2', 'n3'),
      E('e3', 'n3', 'n4', '消费'), E('e4', 'n4', 'n5', '写入'),
      E('e5', 'n5', 'n6', '查询'),
    ]),
  },
  // 11 订单状态机
  {
    title: '订单状态机', description: '待支付 / 已支付 / 已发货 / 已完成 / 已取消', type: 'stateMachine', status: 'published', daysAgo: 7,
    graphData: G([
      N('n1', 'circle', '待支付', 286, 20, COLORS.yellow),
      N('n2', 'circle', '已支付', 286, 160, COLORS.blue),
      N('n3', 'circle', '已发货', 286, 300, COLORS.indigo),
      N('n4', 'circle', '已完成', 286, 440, COLORS.green),
      N('n5', 'circle', '已取消', 520, 160, COLORS.red),
      N('n6', 'terminator', '支付超时', 60, 160, COLORS.red),
    ], [
      E('e1', 'n1', 'n2', '支付成功'), E('e2', 'n2', 'n3', '发货'),
      E('e3', 'n3', 'n4', '签收'), E('e4', 'n1', 'n5', '取消'),
      E('e5', 'n1', 'n6', '30 分钟超时'), E('e6', 'n6', 'n5', '自动取消'),
    ]),
  },
  // 12 工单生命周期
  {
    title: '工单生命周期', description: '新建 / 处理中 / 已解决 / 已关闭', type: 'stateMachine', status: 'archived', daysAgo: 20,
    graphData: G([
      N('n1', 'circle', '新建', 286, 20, COLORS.yellow),
      N('n2', 'circle', '处理中', 286, 160, COLORS.blue),
      N('n3', 'circle', '已解决', 286, 300, COLORS.indigo),
      N('n4', 'circle', '已关闭', 286, 440, COLORS.green),
      N('n5', 'circle', '挂起', 540, 160, COLORS.pink),
    ], [
      E('e1', 'n1', 'n2', '受理'), E('e2', 'n2', 'n3', '解决'),
      E('e3', 'n3', 'n4', '确认'), E('e4', 'n2', 'n5', '待反馈'),
      E('e5', 'n5', 'n2', '恢复处理'),
    ]),
  },
  // 13 订单履约状态机（标准 UML 状态机样式）
  {
    title: '订单履约状态机', description: '订单从创建到完成的全部状态转换，含取消、退款异常分支', type: 'stateMachine', status: 'published', daysAgo: 3,
    graphData: G([
      N('n0', 'circle', '', 346, 20, '#0F172A', 24, 24),
      N('n1', 'roundRect', '待支付', 266, 100, COLORS.yellow, 180, 60, 30),
      N('n2', 'roundRect', '已支付', 266, 200, COLORS.blue, 180, 60, 30),
      N('n3', 'roundRect', '已发货', 266, 300, COLORS.indigo, 180, 60, 30),
      N('n4', 'roundRect', '已签收', 266, 400, COLORS.green, 180, 60, 30),
      N('n5', 'terminator', '完成', 286, 510, COLORS.green, 140, 50, 25),
      N('n6', 'roundRect', '已取消', 526, 200, COLORS.red, 180, 60, 30),
      N('n7', 'roundRect', '退款中', 526, 320, COLORS.pink, 180, 60, 30),
    ], [
      E('e1', 'n0', 'n1', '创建订单'),
      E('e2', 'n1', 'n2', '支付成功'),
      E('e3', 'n2', 'n3', '仓库发货'),
      E('e4', 'n3', 'n4', '买家签收'),
      E('e5', 'n4', 'n5', '交易完成'),
      E('e6', 'n1', 'n6', '超时未支付'),
      E('e7', 'n2', 'n7', '申请退款'),
      E('e8', 'n6', 'n5', '订单关闭'),
      E('e9', 'n7', 'n5', '退款完成'),
      E('e10', 'n7', 'n2', '退款失败，继续交易'),
    ]),
  },
  // 14 软件缺陷状态机
  {
    title: '软件缺陷状态机', description: 'Bug 从提交到关闭的生命周期，含返工与重新打开', type: 'stateMachine', status: 'draft', daysAgo: 1,
    graphData: G([
      N('n0', 'circle', '', 336, 20, '#0F172A', 24, 24),
      N('n1', 'roundRect', '新建', 256, 100, COLORS.yellow, 180, 60, 30),
      N('n2', 'roundRect', '已分配', 256, 200, COLORS.blue, 180, 60, 30),
      N('n3', 'roundRect', '修复中', 256, 300, COLORS.indigo, 180, 60, 30),
      N('n4', 'roundRect', '已修复', 256, 400, COLORS.cyan, 180, 60, 30),
      N('n5', 'roundRect', '待验证', 256, 500, COLORS.purple, 180, 60, 30),
      N('n6', 'roundRect', '已关闭', 256, 600, COLORS.green, 180, 60, 30),
      N('n7', 'terminator', '归档', 276, 700, COLORS.green, 140, 50, 25),
      N('n8', 'roundRect', '重新打开', 520, 300, COLORS.red, 180, 60, 30),
    ], [
      E('e1', 'n0', 'n1', '提交缺陷'),
      E('e2', 'n1', 'n2', '分配开发'),
      E('e3', 'n2', 'n3', '开始修复'),
      E('e4', 'n3', 'n4', '修复完成'),
      E('e5', 'n4', 'n5', '提交验证'),
      E('e6', 'n5', 'n6', '验证通过'),
      E('e7', 'n5', 'n3', '验证不通过，返工'),
      E('e8', 'n6', 'n8', '线上复现'),
      E('e9', 'n8', 'n2', '重新分配'),
      E('e10', 'n1', 'n7', '无效缺陷，直接关闭'),
      E('e11', 'n6', 'n7', '确认关闭'),
    ]),
  },
  // 15 营销活动脑暴草稿（随手画：任意形状自由连线，不守类型规则）
  {
    title: '营销活动脑暴草稿', description: '随手画示例：需求方随手摆的脑暴草图，无类型约束', type: 'freeform', status: 'draft', daysAgo: 0,
    graphData: G([
      N('n1', 'rect', '目标：拉新 10 万', 20, 30, COLORS.blue),
      N('n2', 'circle', '预算 50 万', 340, 20, COLORS.yellow, 160, 60),
      N('n3', 'cloud', '投放渠道', 620, 40, COLORS.cyan, 150, 70),
      N('n4', 'hexagon', '主视觉风格', 120, 230, COLORS.purple, 170, 70),
      N('n5', 'data', '埋点事件表', 420, 230, COLORS.pink, 150, 70),
      N('n6', 'roundRect', 'KOL 合作', 40, 420, COLORS.indigo, 150, 60),
      N('n7', 'diamond', 'ROI 达标？', 560, 430, COLORS.red, 160, 90),
      N('n8', 'rect', '复盘报告', 260, 580, COLORS.green, 150, 60),
    ], [
      E('e1', 'n1', 'n2', '预算拆解'),
      E('e2', 'n2', 'n3', '分配渠道'),
      E('e3', 'n3', 'n5', '上报事件'),
      E('e4', 'n1', 'n4', '输出视觉'),
      E('e5', 'n4', 'n6', '联合宣传'),
      E('e6', 'n5', 'n6', '筛选 KOL'),
      E('e7', 'n6', 'n7', 'ROI 达标？'),
      E('e8', 'n7', 'n8', '达标输出复盘'),
      E('e9', 'n7', 'n3', '不达标加投'),
      E('e10', 'n2', 'n4', '视觉预算'),
    ]),
  },
  // 16 产品发布筹备墙（随手画：便签墙风格，怎么摆都行）
  {
    title: '产品发布筹备墙', description: '随手画示例：发布日的准备事项便签墙', type: 'freeform', status: 'published', daysAgo: 2,
    graphData: G([
      N('n1', 'rect', '发布日 9/18', 300, 20, COLORS.yellow, 160, 60),
      N('n2', 'rect', '文案定稿', 40, 140, COLORS.blue, 150, 60),
      N('n3', 'circle', 'FAQ 准备', 300, 170, COLORS.purple, 150, 60),
      N('n4', 'diamond', '灰度名单', 560, 120, COLORS.indigo, 160, 90),
      N('n5', 'roundRect', '上线检查清单', 40, 320, COLORS.green, 150, 60),
      N('n6', 'cloud', '公告渠道', 560, 320, COLORS.cyan, 150, 70),
      N('n7', 'rect', '值班安排', 300, 440, COLORS.pink, 150, 60),
      N('n8', 'terminator', 'Go / No-Go', 300, 580, COLORS.red, 160, 60),
    ], [
      E('e1', 'n1', 'n2', ''), E('e2', 'n1', 'n3', ''), E('e3', 'n1', 'n4', ''),
      E('e4', 'n4', 'n5', ''), E('e5', 'n2', 'n5', ''), E('e6', 'n5', 'n7', ''),
      E('e7', 'n3', 'n6', ''), E('e8', 'n6', 'n7', ''), E('e9', 'n7', 'n8', ''),
    ]),
  },
];

async function main() {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  console.log('✔ 已连接数据库');

  // 0. 类型迁移：旧 6 种枚举 → 新 4+1 体系（幂等）
  const migrated = await client.query(`
    UPDATE "Document" SET type = CASE
      WHEN type IN ('workflow', 'dataflow') THEN 'flowchart'
      WHEN type = 'architecture' THEN 'structure'
      WHEN type = 'lifecycle' THEN 'stateMachine'
      ELSE type
    END WHERE type IN ('workflow', 'dataflow', 'architecture', 'lifecycle')`);
  if ((migrated.rowCount ?? 0) > 0) console.log(`✔ 类型迁移完成，更新 ${migrated.rowCount} 条旧文档`);

  // 1. 检查 "User" 表结构
  const userCols = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='User' ORDER BY ordinal_position`,
  );
  if (userCols.rows.length === 0) {
    console.error('✘ "User" 表不存在，请先按 schema 建表');
    await client.end();
    process.exit(1);
  }
  const userColNames = userCols.rows.map((r) => r.column_name);
  console.log('✔ "User" 表列:', userColNames.join(', '));

  // 2. 确保 superadmin
  const email = 'superadmin@logicstudio.local';
  const username = 'superadmin';
  let existing = await client.query(`SELECT id, email FROM "User" WHERE email = $1`, [email]);
  let superId: string;
  if (existing.rows.length > 0) {
    superId = existing.rows[0].id;
    console.log('✔ superadmin 已存在:', superId);
  } else {
    const passwordHash = await bcrypt.hash('P@55word', 10);
    const id = 'user_superadmin_000001';
    const cols: string[] = ['id', 'email', 'username', 'password'];
    const vals: string[] = ['$1', '$2', '$3', '$4'];
    const params: unknown[] = [id, email, username, passwordHash];
    if (userColNames.includes('createdat')) { cols.push('createdat'); vals.push('NOW()'); }
    if (userColNames.includes('updatedat')) { cols.push('updatedat'); vals.push('NOW()'); }
    await client.query(`INSERT INTO "User" (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (email) DO NOTHING`, params);
    superId = id;
    console.log('✔ superadmin 已创建:', superId);
  }

  // 3. 灌文档（title 判重）
  const titles = DOCS.map((d) => d.title);
  const dup = await client.query(`SELECT title FROM "Document" WHERE title = ANY($1)`, [titles]);
  const existingTitles = new Set(dup.rows.map((r) => r.title));
  let inserted = 0, skipped = 0;

  for (const d of DOCS) {
    if (existingTitles.has(d.title)) { skipped++; console.log('  跳过（已存在）:', d.title); continue; }
    await client.query(
      `INSERT INTO "Document" (id, title, description, type, status, graphdata, createdby, createdat, updatedat)
       VALUES ($1,$2,$3,$4,$5,$6,$7, NOW() - ($8 || ' days')::interval, NOW() - ($8 || ' days')::interval)`,
      [`doc_seed_${String(DOCS.indexOf(d) + 1).padStart(2, '0')}`, d.title, d.description, d.type, d.status,
        JSON.stringify(d.graphData), superId, d.daysAgo],
    );
    inserted++;
    console.log(`  ✔ ${d.type.padEnd(12)} ${d.status.padEnd(9)} ${d.title}`);
  }

  // 4. 摘要
  const total = await client.query(`SELECT count(*) FROM "Document" WHERE createdby = $1`, [superId]);
  console.log(`\n完成：新增 ${inserted}，跳过 ${skipped}，当前 superadmin 共 ${total.rows[0].count} 个文档`);
  console.log('用 superadmin@logicstudio.local / P@55word 登录 http://localhost:5173 查看');

  await client.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
