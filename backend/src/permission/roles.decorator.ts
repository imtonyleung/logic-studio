import { SetMetadata } from '@nestjs/common';
import type { Role } from './permission.service';

/** Roles metadata key */
export const ROLES_KEY = 'roles';

/**
 * 声明路由所需角色（5.1.2 权限管理）
 *
 * 用法：
 * ```ts
 * @Roles('admin', 'editor')   // 管理员或编辑者可访问
 * @Patch(':id')
 * update() {}
 * ```
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
