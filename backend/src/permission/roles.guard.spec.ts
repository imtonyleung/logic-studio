import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { RolesGuard } from './roles.guard';
import { PermissionService } from './permission.service';
import { ROLES_KEY } from './roles.decorator';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let permissionService: { getUserRole: ReturnType<typeof vi.fn> };
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };

  const createContext = (user?: { userId: string }) => {
    const handler = () => {};
    const request = { user };
    return {
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;
  };

  beforeEach(() => {
    permissionService = { getUserRole: vi.fn() };
    reflector = { getAllAndOverride: vi.fn() };
    guard = new RolesGuard(reflector as any, permissionService as any);
  });

  it('未声明 @Roles 时放行（仅登录即可）', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const ctx = createContext({ userId: 'u1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(permissionService.getUserRole).not.toHaveBeenCalled();
  });

  it('声明空角色数组时放行', async () => {
    reflector.getAllAndOverride.mockReturnValue([]);
    const ctx = createContext({ userId: 'u1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('角色满足要求时放行', async () => {
    reflector.getAllAndOverride.mockReturnValue(['admin', 'editor']);
    permissionService.getUserRole.mockResolvedValue('editor');
    const ctx = createContext({ userId: 'u1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(permissionService.getUserRole).toHaveBeenCalledWith('u1');
  });

  it('角色不满足要求时抛 ForbiddenException', async () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);
    permissionService.getUserRole.mockResolvedValue('viewer');
    const ctx = createContext({ userId: 'u1' });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('缺少 user 时抛 ForbiddenException', async () => {
    reflector.getAllAndOverride.mockReturnValue(['admin']);
    const ctx = createContext(undefined);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('reflector 从 handler 和 class 两级读取 roles metadata', async () => {
    reflector.getAllAndOverride.mockReturnValue(['viewer']);
    permissionService.getUserRole.mockResolvedValue('viewer');
    await guard.canActivate(createContext({ userId: 'u1' }));
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
  });
});
