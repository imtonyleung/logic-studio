import 'reflect-metadata';
import { ROLES_KEY, Roles } from './roles.decorator';

describe('Roles 装饰器', () => {
  it('写入 ROLES_KEY metadata', () => {
    function target() {}
    // Roles(...) 返回装饰器工厂，需应用到目标对象上再读取元数据
    Roles('admin', 'editor')(target);
    const metadata = Reflect.getMetadata(ROLES_KEY, target);
    expect(metadata).toEqual(['admin', 'editor']);
  });

  it('单个角色也正确写入', () => {
    function target() {}
    Roles('viewer')(target);
    const metadata = Reflect.getMetadata(ROLES_KEY, target);
    expect(metadata).toEqual(['viewer']);
  });
});
