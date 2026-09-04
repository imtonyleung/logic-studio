import { describe, expect, it } from 'vitest';
import { hasSymbolDef, polygonPoints, symbolDefForType, SYMBOL_DEFS } from './symbols';

describe('SymbolDef 符号注册表', () => {
  it('已知类型能取到定义', () => {
    const def = symbolDefForType('decision');
    expect(def.geometry).toBe('polygon');
    expect(def.defaultWidth).toBeGreaterThan(0);
  });

  it('未知类型回退为矩形', () => {
    const def = symbolDefForType('no-such-type');
    expect(def.geometry).toBe('rect');
  });

  it('BPMN 决策菱形有 4 个归一化顶点', () => {
    const def = symbolDefForType('diamond');
    const pts = polygonPoints(def, 120, 84);
    expect(pts).toHaveLength(4);
    expect(pts[0]).toEqual([60, 0]);
    expect(pts[1]).toEqual([120, 42]);
  });

  it('hasSymbolDef 判断注册状态', () => {
    expect(hasSymbolDef('state')).toBe(true);
    expect(hasSymbolDef('unknown')).toBe(false);
  });

  it('C7 网络安全素材已注册且带 iconSvg 白线图标', () => {
    const types = ['internet', 'firewall', 'router', 'switch', 'server', 'laptop', 'phone'];
    for (const t of types) {
      const def = symbolDefForType(t);
      expect(def.geometry, t).toBe('rect');
      expect(def.iconSvg, `${t} 应含内嵌图标`).toBeTruthy();
      expect(def.defaultStyle.fontColor, t).toBe('#ffffff');
    }
  });

  it('C7 素材 iconSvg 为合法 SVG path（M 开头）', () => {
    const firewall = symbolDefForType('firewall');
    expect(firewall.iconSvg!.trim().startsWith('M')).toBe(true);
  });
});
