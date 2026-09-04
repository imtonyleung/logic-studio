import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionService, Role } from './permission.service';
import { ROLES_KEY } from './roles.decorator';

/**
 * RolesGuard · 角色守卫（5.1.2 权限管理）
 *
 * 配合 @Roles(...) 装饰器使用：读取 handler 上声明的角色要求，
 * 从 JWT 用户（req.user.userId）查数据库角色，不满足则 403。
 *
 * 未声明 @Roles 的路由直接放行（仅需 JWT 认证）。
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionService: PermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // 未声明角色要求 → 放行（JwtAuthGuard 已保证登录）
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user?.userId) {
      throw new ForbiddenException('未认证用户');
    }

    const role = await this.permissionService.getUserRole(user.userId);
    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException(
        `权限不足：需要角色 ${requiredRoles.join(' 或 ')}，当前为 ${role}`,
      );
    }
    return true;
  }
}
