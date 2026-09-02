import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PermissionService } from './permission.service';

// Mock pg module — vitest vi.mock factory must return a plain object, not a class constructor
const mockQuery = vi.fn();
vi.mock('pg', () => ({
  Client: class MockClient {
    connect() { return Promise.resolve(); }
    query(...args: any[]) { return mockQuery(...args); }
  },
}));

describe('PermissionService', () => {
  let service: PermissionService;
  let configService: ConfigService;

  beforeEach(() => {
    mockQuery.mockReset();
    configService = new ConfigService({ DATABASE_URL: 'postgres://test' });
    service = new PermissionService(configService);
  });

  describe('getUserRole', () => {
    it('返回数据库中的角色', async () => {
      mockQuery.mockResolvedValue({ rows: [{ role: 'admin' }] });
      await expect(service.getUserRole('u1')).resolves.toBe('admin');
      expect(mockQuery).toHaveBeenCalledWith(
        'SELECT role FROM users WHERE id = $1',
        ['u1'],
      );
    });

    it('未查到用户时默认 viewer', async () => {
      mockQuery.mockResolvedValue({ rows: [] });
      await expect(service.getUserRole('u1')).resolves.toBe('viewer');
    });
  });

  describe('canEditDocument', () => {
    it('文档所有者可编辑', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ owner_id: 'u1' }] })
        .mockResolvedValueOnce({ rows: [{ role: 'viewer' }] });
      await expect(service.canEditDocument('u1', 'd1')).resolves.toBe(true);
    });

    it('管理员可编辑任意文档', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ owner_id: 'u2' }] })
        .mockResolvedValueOnce({ rows: [{ role: 'admin' }] });
      await expect(service.canEditDocument('u1', 'd1')).resolves.toBe(true);
    });

    it('非所有者且非管理员不可编辑', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ owner_id: 'u2' }] })
        .mockResolvedValueOnce({ rows: [{ role: 'viewer' }] });
      await expect(service.canEditDocument('u1', 'd1')).resolves.toBe(false);
    });

    it('文档不存在时抛 NotFoundException', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
      await expect(service.canEditDocument('u1', 'missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
