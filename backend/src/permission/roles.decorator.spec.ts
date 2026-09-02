import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { ROLES_KEY, Roles } from './roles.decorator';

describe('Roles 装饰器', () => {
  it('写入 ROLES_KEY metadata', () => {
    const target = {};
    // Roles(...) 返回装饰器工厂，需应用到目标对象上再读取元数据
    Roles('admin', 'editor')(target);
    const metadata = Reflect.getMetadata(ROLES_KEY, target);
    expect(metadata).toEqual(['admin', 'editor']);
  });

  it('单个角色也正确写入', () => {
    const target = {};
    Roles('viewer')(target);
    const metadata = Reflect.getMetadata(ROLES_KEY, target);
    expect(metadata).toEqual(['viewer']);
  });
});
