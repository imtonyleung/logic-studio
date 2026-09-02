import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';

@Injectable()
export class SeedService {
  private db: Client;

  constructor(private configService: ConfigService) {
    this.db = new Client({ connectionString: this.configService.get('DATABASE_URL')! });
  }

  async seed() {
    await this.db.connect();
    try {
      // 检查是否已有用户
      const count = await this.db.query('SELECT COUNT(*) FROM users');
      if (parseInt(count.rows[0].count) > 0) {
        console.log('Database already has data, skipping seed');
        return;
      }

      // 创建默认用户
      const bcrypt = require('bcryptjs');
      const hashedPassword = await bcrypt.hash('password123', 10);
      
      await this.db.query(
        `INSERT INTO users (id, email, username, password_hash, is_active, email_verified, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, TRUE, TRUE, NOW(), NOW())`,
        ['test@example.com', 'testuser', hashedPassword],
      );

      // ───────────────────────────────────────────────────────────────────────
      // 行业模板库（10 个模板，覆盖 4+1 图类型）
      // ───────────────────────────────────────────────────────────────────────

      // 1. 用户登录流程（flowchart）
      const loginFlow = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'terminator', x: 400, y: 30, width: 120, height: 40, label: '开始', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n2', type: 'process', x: 370, y: 120, width: 180, height: 50, label: '输入用户名和密码', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n3', type: 'decision', x: 390, y: 220, width: 140, height: 60, label: '验证凭据', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n4', type: 'process', x: 250, y: 330, width: 160, height: 50, label: '显示错误提示', style: { fillColor: '#FFEBEE', strokeColor: '#C62828' } },
          { id: 'n5', type: 'process', x: 450, y: 330, width: 160, height: 50, label: '生成 Token', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n6', type: 'terminator', x: 470, y: 430, width: 120, height: 40, label: '登录成功', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n3' },
          { id: 'e3', source: 'n3', target: 'n4', label: '无效' },
          { id: 'e4', source: 'n4', target: 'n2', style: { strokeColor: '#C62828', dashArray: '5,5' } },
          { id: 'e5', source: 'n3', target: 'n5', label: '有效' },
          { id: 'e6', source: 'n5', target: 'n6' },
        ],
      });

      // 2. 订单处理流程（flowchart 泳道）
      const orderFlow = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'terminator', x: 350, y: 30, width: 120, height: 40, label: '收到订单', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n2', type: 'process', x: 330, y: 110, width: 160, height: 50, label: '库存检查', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n3', type: 'decision', x: 350, y: 210, width: 120, height: 60, label: '库存充足?', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n4', type: 'process', x: 100, y: 320, width: 160, height: 50, label: '通知采购补货', style: { fillColor: '#FFEBEE', strokeColor: '#C62828' } },
          { id: 'n5', type: 'process', x: 350, y: 320, width: 160, height: 50, label: '安排发货', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n6', type: 'process', x: 350, y: 420, width: 160, height: 50, label: '更新订单状态', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n7', type: 'terminator', x: 360, y: 520, width: 120, height: 40, label: '订单完成', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n3' },
          { id: 'e3', source: 'n3', target: 'n4', label: '否' },
          { id: 'e4', source: 'n3', target: 'n5', label: '是' },
          { id: 'e5', source: 'n4', target: 'n2', style: { dashArray: '5,5' } },
          { id: 'e6', source: 'n5', target: 'n6' },
          { id: 'e7', source: 'n6', target: 'n7' },
        ],
      });

      // 3. 请假审批流程（flowchart 多级审批）
      const leaveApproval = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'terminator', x: 360, y: 20, width: 120, height: 40, label: '提交申请', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n2', type: 'process', x: 340, y: 100, width: 160, height: 50, label: '直属主管审批', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n3', type: 'decision', x: 350, y: 200, width: 140, height: 60, label: '通过?', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n4', type: 'process', x: 100, y: 310, width: 160, height: 50, label: '驳回并通知', style: { fillColor: '#FFEBEE', strokeColor: '#C62828' } },
          { id: 'n5', type: 'process', x: 350, y: 310, width: 160, height: 50, label: '部门经理审批', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n6', type: 'decision', x: 350, y: 410, width: 140, height: 60, label: '通过?', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n7', type: 'process', x: 560, y: 310, width: 160, height: 50, label: 'HR 备案', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n8', type: 'terminator', x: 560, y: 420, width: 120, height: 40, label: '审批完成', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n3' },
          { id: 'e3', source: 'n3', target: 'n4', label: '驳回' },
          { id: 'e4', source: 'n4', target: 'n1', style: { dashArray: '5,5' } },
          { id: 'e5', source: 'n3', target: 'n5', label: '通过' },
          { id: 'e6', source: 'n5', target: 'n6' },
          { id: 'e7', source: 'n6', target: 'n7', label: '通过' },
          { id: 'e8', source: 'n7', target: 'n8' },
          { id: 'e9', source: 'n6', target: 'n4', label: '驳回' },
          { id: 'e10', source: 'n6', target: 'n5', label: '>3天', style: { dashArray: '5,5' } },
        ],
      });

      // 4. 项目组织结构图（structure）
      const orgChart = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'roundRect', x: 280, y: 20, width: 180, height: 50, label: 'CEO', style: { fillColor: '#1A237E', strokeColor: '#0D47A1', fontColor: '#FFFFFF', fontSize: 16, fontWeight: 'bold' } },
          { id: 'n2', type: 'roundRect', x: 50, y: 120, width: 160, height: 50, label: '技术部', style: { fillColor: '#1565C0', strokeColor: '#0D47A1', fontColor: '#FFFFFF' } },
          { id: 'n3', type: 'roundRect', x: 250, y: 120, width: 160, height: 50, label: '产品部', style: { fillColor: '#00838F', strokeColor: '#006064', fontColor: '#FFFFFF' } },
          { id: 'n4', type: 'roundRect', x: 450, y: 120, width: 160, height: 50, label: '市场部', style: { fillColor: '#2E7D32', strokeColor: '#1B5E20', fontColor: '#FFFFFF' } },
          { id: 'n5', type: 'roundRect', x: 650, y: 120, width: 160, height: 50, label: '运营部', style: { fillColor: '#E65100', strokeColor: '#BF360C', fontColor: '#FFFFFF' } },
          { id: 'n6', type: 'roundRect', x: 20, y: 220, width: 140, height: 45, label: '前端组', style: { fillColor: '#BBDEFB', strokeColor: '#1565C0' } },
          { id: 'n7', type: 'roundRect', x: 100, y: 220, width: 140, height: 45, label: '后端组', style: { fillColor: '#BBDEFB', strokeColor: '#1565C0' } },
          { id: 'n8', type: 'roundRect', x: 250, y: 220, width: 160, height: 45, label: 'UX 设计组', style: { fillColor: '#B2EBF2', strokeColor: '#00838F' } },
          { id: 'n9', type: 'roundRect', x: 450, y: 220, width: 160, height: 45, label: '品牌推广组', style: { fillColor: '#C8E6C9', strokeColor: '#2E7D32' } },
          { id: 'n10', type: 'roundRect', x: 650, y: 220, width: 160, height: 45, label: '客服组', style: { fillColor: '#FFE0B2', strokeColor: '#E65100' } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n1', target: 'n3' },
          { id: 'e3', source: 'n1', target: 'n4' },
          { id: 'e4', source: 'n1', target: 'n5' },
          { id: 'e5', source: 'n2', target: 'n6' },
          { id: 'e6', source: 'n2', target: 'n7' },
          { id: 'e7', source: 'n3', target: 'n8' },
          { id: 'e8', source: 'n4', target: 'n9' },
          { id: 'e9', source: 'n5', target: 'n10' },
        ],
      });

      // 5. 系统模块架构图（structure）
      const systemArch = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'selfContainedSystem', x: 280, y: 20, width: 200, height: 50, label: '电商平台系统', style: { fillColor: '#1A237E', strokeColor: '#0D47A1', fontColor: '#FFFFFF', fontSize: 16, fontWeight: 'bold' } },
          { id: 'n2', type: 'rect', x: 30, y: 120, width: 140, height: 60, label: '用户模块', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n3', type: 'rect', x: 190, y: 120, width: 140, height: 60, label: '商品模块', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n4', type: 'rect', x: 350, y: 120, width: 140, height: 60, label: '订单模块', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n5', type: 'rect', x: 510, y: 120, width: 140, height: 60, label: '支付模块', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n6', type: 'rect', x: 670, y: 120, width: 140, height: 60, label: '物流模块', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n7', type: 'database', x: 190, y: 230, width: 140, height: 60, label: 'MySQL 主库', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n8', type: 'database', x: 370, y: 230, width: 140, height: 60, label: 'Redis 缓存', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n9', type: 'cloud', x: 550, y: 230, width: 140, height: 60, label: '对象存储OSS', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n10', type: 'rect', x: 190, y: 340, width: 160, height: 50, label: '消息队列 (MQ)', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
          { id: 'n11', type: 'rect', x: 400, y: 340, width: 160, height: 50, label: '日志收集 (ELK)', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
        ],
        edges: [
          { id: 'e1', source: 'n2', target: 'n7' },
          { id: 'e2', source: 'n3', target: 'n7' },
          { id: 'e3', source: 'n4', target: 'n7' },
          { id: 'e4', source: 'n4', target: 'n8' },
          { id: 'e5', source: 'n5', target: 'n8' },
          { id: 'e6', source: 'n3', target: 'n9' },
          { id: 'e7', source: 'n4', target: 'n10' },
          { id: 'e8', source: 'n5', target: 'n11' },
          { id: 'e9', source: 'n6', target: 'n10' },
        ],
      });

      // 6. API 请求时序图（sequence）
      const apiSequence = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'actor', x: 50, y: 30, width: 100, height: 40, label: '客户端', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n2', type: 'rect', x: 250, y: 30, width: 100, height: 40, label: 'API Gateway', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n3', type: 'rect', x: 450, y: 30, width: 100, height: 40, label: '业务服务', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n4', type: 'database', x: 650, y: 30, width: 100, height: 40, label: '数据库', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
          { id: 'n5', type: 'message', x: 50, y: 120, width: 200, height: 30, label: '1. HTTP POST /api/orders', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#1565C0' } },
          { id: 'n6', type: 'message', x: 250, y: 180, width: 200, height: 30, label: '2. 路由到订单服务', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#E65100' } },
          { id: 'n7', type: 'message', x: 450, y: 240, width: 200, height: 30, label: '3. INSERT INTO orders', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#2E7D32' } },
          { id: 'n8', type: 'message', x: 650, y: 300, width: 200, height: 30, label: '4. 返回结果', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#7B1FA2' } },
          { id: 'n9', type: 'message', x: 450, y: 360, width: 200, height: 30, label: '5. 返回订单 ID', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#2E7D32' } },
          { id: 'n10', type: 'message', x: 250, y: 420, width: 200, height: 30, label: '6. JSON 响应返回', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#E65100' } },
          { id: 'n11', type: 'message', x: 50, y: 480, width: 200, height: 30, label: '7. 渲染订单页面', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#1565C0' } },
          { id: 'l1', type: 'lifeseline', x: 100, y: 80, width: 2, height: 460, label: '', style: { fillColor: '#1565C0', strokeColor: '#1565C0', strokeWidth: 1, opacity: 0.3 } },
          { id: 'l2', type: 'lifeseline', x: 300, y: 80, width: 2, height: 400, label: '', style: { fillColor: '#E65100', strokeColor: '#E65100', strokeWidth: 1, opacity: 0.3 } },
          { id: 'l3', type: 'lifeseline', x: 500, y: 80, width: 2, height: 340, label: '', style: { fillColor: '#2E7D32', strokeColor: '#2E7D32', strokeWidth: 1, opacity: 0.3 } },
          { id: 'l4', type: 'lifeseline', x: 700, y: 80, width: 2, height: 280, label: '', style: { fillColor: '#7B1FA2', strokeColor: '#7B1FA2', strokeWidth: 1, opacity: 0.3 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n5' },
          { id: 'e5', source: 'n5', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n6' },
          { id: 'e6', source: 'n6', target: 'n3' },
          { id: 'e3', source: 'n3', target: 'n7' },
          { id: 'e7', source: 'n7', target: 'n4' },
          { id: 'e8', source: 'n4', target: 'n8' },
          { id: 'e9', source: 'n8', target: 'n3' },
          { id: 'e10', source: 'n3', target: 'n9' },
          { id: 'e11', source: 'n9', target: 'n2' },
          { id: 'e12', source: 'n2', target: 'n10' },
          { id: 'e13', source: 'n10', target: 'n1' },
          { id: 'e14', source: 'n1', target: 'n11' },
        ],
      });

      // 7. 用户注册时序图（sequence）
      const registerSequence = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'actor', x: 40, y: 20, width: 100, height: 40, label: '用户', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n2', type: 'rect', x: 230, y: 20, width: 120, height: 40, label: '前端页面', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n3', type: 'rect', x: 420, y: 20, width: 120, height: 40, label: '注册服务', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n4', type: 'rect', x: 610, y: 20, width: 120, height: 40, label: '邮件服务', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
          { id: 'n5', type: 'message', x: 40, y: 100, width: 190, height: 30, label: '1. 填写注册表单', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#1565C0' } },
          { id: 'n6', type: 'message', x: 230, y: 160, width: 190, height: 30, label: '2. POST /api/register', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#E65100' } },
          { id: 'n7', type: 'message', x: 420, y: 220, width: 190, height: 30, label: '3. 校验参数', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#2E7D32' } },
          { id: 'n8', type: 'message', x: 420, y: 280, width: 190, height: 30, label: '4. 发送验证邮件', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#2E7D32' } },
          { id: 'n9', type: 'message', x: 610, y: 340, width: 190, height: 30, label: '5. 邮件发送成功', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#7B1FA2' } },
          { id: 'n10', type: 'message', x: 420, y: 400, width: 190, height: 30, label: '6. 返回注册成功', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#2E7D32' } },
          { id: 'n11', type: 'message', x: 230, y: 460, width: 190, height: 30, label: '7. 跳转验证页', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#E65100' } },
          { id: 'n12', type: 'message', x: 40, y: 520, width: 190, height: 30, label: '8. 提示查收邮件', style: { fillColor: 'transparent', strokeColor: 'transparent', fontColor: '#1565C0' } },
          { id: 'l1', type: 'lifeseline', x: 90, y: 70, width: 2, height: 500, label: '', style: { fillColor: '#1565C0', strokeColor: '#1565C0', opacity: 0.3 } },
          { id: 'l2', type: 'lifeseline', x: 290, y: 70, width: 2, height: 450, label: '', style: { fillColor: '#E65100', strokeColor: '#E65100', opacity: 0.3 } },
          { id: 'l3', type: 'lifeseline', x: 480, y: 70, width: 2, height: 390, label: '', style: { fillColor: '#2E7D32', strokeColor: '#2E7D32', opacity: 0.3 } },
          { id: 'l4', type: 'lifeseline', x: 670, y: 70, width: 2, height: 330, label: '', style: { fillColor: '#7B1FA2', strokeColor: '#7B1FA2', opacity: 0.3 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n5' },
          { id: 'e5', source: 'n5', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n6' },
          { id: 'e6', source: 'n6', target: 'n3' },
          { id: 'e3', source: 'n3', target: 'n7' },
          { id: 'e7', source: 'n3', target: 'n8' },
          { id: 'e8', source: 'n8', target: 'n4' },
          { id: 'e9', source: 'n4', target: 'n9' },
          { id: 'e10', source: 'n9', target: 'n3' },
          { id: 'e11', source: 'n3', target: 'n10' },
          { id: 'e12', source: 'n10', target: 'n2' },
          { id: 'e13', source: 'n2', target: 'n11' },
          { id: 'e14', source: 'n11', target: 'n1' },
          { id: 'e15', source: 'n1', target: 'n12' },
        ],
      });

      // 8. 订单状态机（stateMachine）
      const orderStateMachine = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'state', x: 350, y: 10, width: 140, height: 50, label: '待支付', style: { fillColor: '#FFF3E0', strokeColor: '#E65100', borderRadius: 20 } },
          { id: 'n2', type: 'state', x: 350, y: 110, width: 140, height: 50, label: '已支付', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0', borderRadius: 20 } },
          { id: 'n3', type: 'state', x: 100, y: 210, width: 140, height: 50, label: '已取消', style: { fillColor: '#FFEBEE', strokeColor: '#C62828', borderRadius: 20 } },
          { id: 'n4', type: 'state', x: 350, y: 210, width: 140, height: 50, label: '已发货', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n5', type: 'state', x: 350, y: 310, width: 140, height: 50, label: '已送达', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n6', type: 'state', x: 350, y: 410, width: 140, height: 50, label: '已完成', style: { fillColor: '#1B5E20', strokeColor: '#0D47A1', fontColor: '#FFFFFF', borderRadius: 20 } },
          { id: 'n7', type: 'state', x: 100, y: 410, width: 140, height: 50, label: '退款中', style: { fillColor: '#FFEBEE', strokeColor: '#C62828', borderRadius: 20 } },
          { id: 'n8', type: 'state', x: 100, y: 510, width: 140, height: 50, label: '已退款', style: { fillColor: '#FFEBEE', strokeColor: '#C62828', borderRadius: 20, opacity: 0.7 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', label: '支付成功' },
          { id: 'e2', source: 'n1', target: 'n3', label: '取消订单' },
          { id: 'e3', source: 'n2', target: 'n4', label: '发货' },
          { id: 'e4', source: 'n2', target: 'n7', label: '申请退款' },
          { id: 'e5', source: 'n4', target: 'n5', label: '送达确认' },
          { id: 'e6', source: 'n5', target: 'n6', label: '自动确认' },
          { id: 'e7', source: 'n4', target: 'n7', label: '退货退款' },
          { id: 'e8', source: 'n7', target: 'n8', label: '退款完成' },
        ],
      });

      // 9. 文档审批状态机（stateMachine）
      const docApprovalState = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'state', x: 350, y: 10, width: 120, height: 45, label: '草稿', style: { fillColor: '#F5F5F5', strokeColor: '#9E9E9E', borderRadius: 20 } },
          { id: 'n2', type: 'state', x: 350, y: 100, width: 120, height: 45, label: '待审核', style: { fillColor: '#FFF3E0', strokeColor: '#E65100', borderRadius: 20 } },
          { id: 'n3', type: 'state', x: 100, y: 190, width: 120, height: 45, label: '已驳回', style: { fillColor: '#FFEBEE', strokeColor: '#C62828', borderRadius: 20 } },
          { id: 'n4', type: 'state', x: 350, y: 190, width: 120, height: 45, label: '审核中', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0', borderRadius: 20 } },
          { id: 'n5', type: 'state', x: 350, y: 280, width: 120, height: 45, label: '已通过', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', borderRadius: 20 } },
          { id: 'n6', type: 'state', x: 350, y: 370, width: 120, height: 45, label: '已发布', style: { fillColor: '#1B5E20', strokeColor: '#0D47A1', fontColor: '#FFFFFF', borderRadius: 20 } },
          { id: 'n7', type: 'state', x: 100, y: 370, width: 120, height: 45, label: '已归档', style: { fillColor: '#F5F5F5', strokeColor: '#9E9E9E', borderRadius: 20, opacity: 0.7 } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', label: '提交审核' },
          { id: 'e2', source: 'n2', target: 'n4', label: '分配审核人' },
          { id: 'e3', source: 'n4', target: 'n3', label: '驳回' },
          { id: 'e4', source: 'n3', target: 'n1', label: '重新编辑', style: { dashArray: '5,5' } },
          { id: 'e5', source: 'n4', target: 'n5', label: '审核通过' },
          { id: 'e6', source: 'n5', target: 'n6', label: '发布' },
          { id: 'e7', source: 'n6', target: 'n7', label: '30天后归档' },
          { id: 'e8', source: 'n2', target: 'n3', label: '直接驳回' },
        ],
      });

      // 10. 产品路线图（freeform 自由画）
      const productRoadmap = JSON.stringify({
        schemaVersion: '1.0',
        nodes: [
          { id: 'n1', type: 'roundRect', x: 50, y: 20, width: 200, height: 50, label: '🎯 Q1 目标：MVP 上线', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0', fontSize: 14, fontWeight: 'bold' } },
          { id: 'n2', type: 'rect', x: 50, y: 90, width: 200, height: 40, label: '✅ 用户注册登录', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n3', type: 'rect', x: 50, y: 145, width: 200, height: 40, label: '✅ 核心业务流程', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32' } },
          { id: 'n4', type: 'rect', x: 50, y: 200, width: 200, height: 40, label: '🔧 基础权限系统', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n5', type: 'roundRect', x: 320, y: 20, width: 200, height: 50, label: '🎯 Q2 目标：增长引擎', style: { fillColor: '#FFF3E0', strokeColor: '#E65100', fontSize: 14, fontWeight: 'bold' } },
          { id: 'n6', type: 'rect', x: 320, y: 90, width: 200, height: 40, label: '📊 数据分析看板', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n7', type: 'rect', x: 320, y: 145, width: 200, height: 40, label: '🔔 消息推送系统', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n8', type: 'rect', x: 320, y: 200, width: 200, height: 40, label: '🌐 多语言支持', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
          { id: 'n9', type: 'roundRect', x: 590, y: 20, width: 200, height: 50, label: '🎯 Q3 目标：生态建设', style: { fillColor: '#E8F5E9', strokeColor: '#2E7D32', fontSize: 14, fontWeight: 'bold' } },
          { id: 'n10', type: 'rect', x: 590, y: 90, width: 200, height: 40, label: '🔌 开放 API', style: { fillColor: '#E3F2FD', strokeColor: '#1565C0' } },
          { id: 'n11', type: 'rect', x: 590, y: 145, width: 200, height: 40, label: '🧩 插件市场', style: { fillColor: '#F3E5F5', strokeColor: '#7B1FA2' } },
          { id: 'n12', type: 'rect', x: 590, y: 200, width: 200, height: 40, label: '📱 移动端适配', style: { fillColor: '#FFF3E0', strokeColor: '#E65100' } },
          { id: 'n13', type: 'roundRect', x: 50, y: 290, width: 740, height: 50, label: '🎯 长期愿景：成为行业领先的一站式流程管理平台', style: { fillColor: '#1A237E', strokeColor: '#0D47A1', fontColor: '#FFFFFF', fontSize: 16, fontWeight: 'bold' } },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', style: { strokeColor: '#1565C0', strokeWidth: 1 } },
          { id: 'e2', source: 'n2', target: 'n3', style: { strokeColor: '#1565C0', strokeWidth: 1 } },
          { id: 'e3', source: 'n3', target: 'n4', style: { strokeColor: '#1565C0', strokeWidth: 1 } },
          { id: 'e4', source: 'n4', target: 'n5', style: { strokeColor: '#E65100', strokeWidth: 2, dashArray: '8,4' } },
          { id: 'e5', source: 'n5', target: 'n6', style: { strokeColor: '#E65100', strokeWidth: 1 } },
          { id: 'e6', source: 'n6', target: 'n7', style: { strokeColor: '#E65100', strokeWidth: 1 } },
          { id: 'e7', source: 'n7', target: 'n8', style: { strokeColor: '#E65100', strokeWidth: 1 } },
          { id: 'e8', source: 'n8', target: 'n9', style: { strokeColor: '#2E7D32', strokeWidth: 2, dashArray: '8,4' } },
          { id: 'e9', source: 'n9', target: 'n10', style: { strokeColor: '#2E7D32', strokeWidth: 1 } },
          { id: 'e10', source: 'n10', target: 'n11', style: { strokeColor: '#2E7D32', strokeWidth: 1 } },
          { id: 'e11', source: 'n11', target: 'n12', style: { strokeColor: '#2E7D32', strokeWidth: 1 } },
          { id: 'e12', source: 'n12', target: 'n13', style: { strokeColor: '#1A237E', strokeWidth: 2, dashArray: '8,4' } },
        ],
      });

      // 插入模板（公开模板，无 owner）
      await this.db.query(
        `INSERT INTO templates (id, name, description, category, owner_id, created_by, is_public, status, thumbnail_url, content_json, created_at, updated_at)
         VALUES 
         (gen_random_uuid(), '用户登录流程', '用户登录验证的标准流程图，包含凭据校验和重试逻辑', 'flowchart', NULL, NULL, TRUE, 'active', NULL, $1, NOW(), NOW()),
         (gen_random_uuid(), '订单处理流程', '电商订单处理流程，涵盖库存检查、发货和状态更新', 'flowchart', NULL, NULL, TRUE, 'active', NULL, $2, NOW(), NOW()),
         (gen_random_uuid(), '请假审批流程', '多级审批流程，主管和部门经理两级审批，含驳回重提', 'flowchart', NULL, NULL, TRUE, 'active', NULL, $3, NOW(), NOW()),
         (gen_random_uuid(), '项目组织结构图', '公司组织架构模板，展示 CEO 下属各部门及团队分组', 'structure', NULL, NULL, TRUE, 'active', NULL, $4, NOW(), NOW()),
         (gen_random_uuid(), '系统模块架构图', '电商平台系统架构，展示业务模块与基础设施', 'structure', NULL, NULL, TRUE, 'active', NULL, $5, NOW(), NOW()),
         (gen_random_uuid(), 'API 请求时序', '订单创建 API 的完整请求时序，客户端到数据库全链路', 'sequence', NULL, NULL, TRUE, 'active', NULL, $6, NOW(), NOW()),
         (gen_random_uuid(), '用户注册时序', '用户注册流程时序，含前端校验和邮件验证', 'sequence', NULL, NULL, TRUE, 'active', NULL, $7, NOW(), NOW()),
         (gen_random_uuid(), '订单状态机', '电商订单全生命周期状态流转，含支付、发货、退款', 'stateMachine', NULL, NULL, TRUE, 'active', NULL, $8, NOW(), NOW()),
         (gen_random_uuid(), '文档审批状态机', '文档从草稿到发布的完整状态流转，含驳回和归档', 'stateMachine', NULL, NULL, TRUE, 'active', NULL, $9, NOW(), NOW()),
         (gen_random_uuid(), '产品路线图', '产品年度路线图，按季度分阶段规划，展示从 MVP 到长期愿景', 'freeform', NULL, NULL, TRUE, 'active', NULL, $10, NOW(), NOW())`,
        [
          loginFlow,       // $1
          orderFlow,       // $2
          leaveApproval,   // $3
          orgChart,        // $4
          systemArch,      // $5
          apiSequence,     // $6
          registerSequence,// $7
          orderStateMachine,// $8
          docApprovalState,// $9
          productRoadmap,  // $10
        ],
      );

      console.log('Seed completed successfully — 10 industry templates created');
    } catch (err) {
      console.error('Seed failed:', err.message);
    } finally {
      await this.db.end();
    }
  }
}