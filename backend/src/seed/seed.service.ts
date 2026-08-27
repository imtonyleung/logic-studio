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

      // 创建默认模板
      const flowchartTemplate = JSON.stringify({
        nodes: [
          { id: 'start', type: 'process', x: 400, y: 50, label: '开始' },
          { id: 'process1', type: 'process', x: 400, y: 150, label: '处理步骤1' },
          { id: 'decision1', type: 'decision', x: 400, y: 250, label: '判断?' },
          { id: 'end', type: 'terminator', x: 400, y: 350, label: '结束' },
        ],
        edges: [
          { id: 'e1', source: 'start', target: 'process1' },
          { id: 'e2', source: 'process1', target: 'decision1' },
          { id: 'e3', source: 'decision1', target: 'end', label: '是' },
          { id: 'e4', source: 'decision1', target: 'process1', label: '否' },
        ],
      });

      const structureTemplate = JSON.stringify({
        nodes: [
          { id: 'node1', type: 'hierarchy', x: 400, y: 50, label: '根节点' },
          { id: 'node2', type: 'hierarchy', x: 200, y: 150, label: '子节点1' },
          { id: 'node3', type: 'hierarchy', x: 600, y: 150, label: '子节点2' },
        ],
        edges: [
          { id: 'e1', source: 'node1', target: 'node2' },
          { id: 'e2', source: 'node1', target: 'node3' },
        ],
      });

      // 插入模板（公开模板，无 owner）
      await this.db.query(
        `INSERT INTO templates (id, name, description, category, owner_id, created_by, is_public, status, thumbnail_url, metadata_json, created_at, updated_at)
         VALUES 
         (gen_random_uuid(), '流程图模板', '标准流程图示例', 'flowchart', NULL, NULL, TRUE, 'active', NULL, '{}', NOW(), NOW()),
         (gen_random_uuid(), '组织结构图', '公司组织结构示例', 'structure', NULL, NULL, TRUE, 'active', NULL, '{}', NOW(), NOW())`,
      );

      console.log('Seed completed successfully');
    } catch (err) {
      console.error('Seed failed:', err.message);
    } finally {
      await this.db.end();
    }
  }
}
