import { Injectable, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { Client } from 'pg';
import { ConfigService } from '@nestjs/config';

export type Role = 'admin' | 'editor' | 'viewer' | 'superadmin';
export type TeamMemberRole = 'owner' | 'admin' | 'editor' | 'viewer';

export interface User {
  id: string;
  email: string;
  username: string;
  role: Role;
}

export interface Team {
  id: string;
  name: string;
  owner_id: string;
  created_at: Date;
}

export interface TeamMember {
  team_id: string;
  user_id: string;
  role: TeamMemberRole;
  joined_at: Date;
}

@Injectable()
export class PermissionService {
  private readonly logger = new Logger(PermissionService.name);
  private db: Client;

  constructor(private configService: ConfigService) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('Permission service DB connection failed:', err.message),
      );
    }
  }

  /** 获取用户角色 */
  async getUserRole(userId: string): Promise<Role> {
    const result = await this.db.query(
      'SELECT role FROM users WHERE id = $1',
      [userId],
    );
    return result.rows[0]?.role || 'viewer';
  }

  /** 检查用户是否有编辑权限 */
  async canEditDocument(userId: string, documentId: string): Promise<boolean> {
    // 检查是否是文档所有者
    const docResult = await this.db.query(
      'SELECT owner_id FROM documents WHERE id = $1',
      [documentId],
    );
    if (docResult.rows.length === 0) {
      throw new NotFoundException('Document not found');
    }
    if (docResult.rows[0].owner_id === userId) {
      return true;
    }

    // 检查是否是管理员
    const role = await this.getUserRole(userId);
    if (role === 'admin') {
      return true;
    }

    // 检查团队权限（简化版）
    return false;
  }

  /** 获取团队列表 */
  async getTeams(userId: string): Promise<Team[]> {
    const result = await this.db.query(
      `SELECT DISTINCT t.* FROM teams t
       JOIN team_members tm ON t.id = tm.team_id
       WHERE tm.user_id = $1`,
      [userId],
    );
    return result.rows;
  }

  /** 添加团队成员 */
  async addTeamMember(
    teamId: string,
    userId: string,
    role: TeamMemberRole,
    memberId: string,
  ): Promise<void> {
    const result = await this.db.query(
      `INSERT INTO team_members (team_id, user_id, role, joined_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING *`,
      [teamId, userId, role],
    );

    // 同时给用户文档权限
    await this.db.query(
      `INSERT INTO document_permissions (document_id, user_id, permission, granted_by, granted_at)
       VALUES (gen_random_uuid(), $1, $2, $3, NOW())
       ON CONFLICT DO NOTHING`,
      [memberId, role, result.rows[0].id],
    );
  }

  /** 获取团队成员列表 */
  async getTeamMembers(teamId: string): Promise<TeamMember[]> {
    const result = await this.db.query(
      'SELECT * FROM team_members WHERE team_id = $1 ORDER BY joined_at',
      [teamId],
    );
    return result.rows;
  }

  /** 更新团队成员角色 */
  async updateTeamMemberRole(
    teamId: string,
    userId: string,
    role: TeamMemberRole,
  ): Promise<void> {
    const result = await this.db.query(
      `UPDATE team_members SET role = $1 WHERE team_id = $2 AND user_id = $3
       RETURNING *`,
      [role, teamId, userId],
    );
    if (result.rows.length === 0) {
      throw new NotFoundException('Team member not found');
    }
  }

  /** 移除团队成员 */
  async removeTeamMember(teamId: string, userId: string): Promise<void> {
    await this.db.query(
      'DELETE FROM team_members WHERE team_id = $1 AND user_id = $2',
      [teamId, userId],
    );
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
