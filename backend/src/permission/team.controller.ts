import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';
import { PermissionService, TeamMemberRole } from './permission.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('teams')
export class TeamController {
  constructor(private readonly permissionService: PermissionService) {}

  /** GET /api/teams — 获取我的团队 */
  @Get()
  async getTeams(@Request() req) {
    return this.permissionService.getTeams(req.user.userId);
  }

  /** POST /api/teams/:id/members — 添加成员 */
  @Post(':id/members')
  @Roles('admin')
  async addMember(
    @Param('id') teamId: string,
    @Request() req,
    @Body() body: { user_id: string; role: TeamMemberRole },
  ) {
    await this.permissionService.addTeamMember(
      teamId,
      req.user.userId,
      body.role,
      body.user_id,
    );
    return { success: true };
  }

  /** GET /api/teams/:id/members — 获取成员列表 */
  @Get(':id/members')
  async getMembers(@Param('id') teamId: string) {
    return this.permissionService.getTeamMembers(teamId);
  }

  /** PATCH /api/teams/:id/members/:userId — 更新成员角色 */
  @Patch(':id/members/:userId')
  @Roles('admin')
  async updateMemberRole(
    @Param('id') teamId: string,
    @Param('userId') userId: string,
    @Body() body: { role: TeamMemberRole },
  ) {
    await this.permissionService.updateTeamMemberRole(teamId, userId, body.role);
    return { success: true };
  }

  /** DELETE /api/teams/:id/members/:userId — 移除成员 */
  @Delete(':id/members/:userId')
  @Roles('admin')
  async removeMember(
    @Param('id') teamId: string,
    @Param('userId') userId: string,
    @Request() req,
  ) {
    if (teamId !== req.user.userId) {
      throw new ForbiddenException('Only team owner can remove members');
    }
    await this.permissionService.removeTeamMember(teamId, userId);
    return { success: true };
  }
}
