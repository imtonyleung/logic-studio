/**
 * 左侧栏形状可添加性冒烟测试（UAT 清洗用）
 *
 * 直接引用 ShapePanel 的真实目录（CATEGORY_MAP / ALL_SHAPE_TYPES / CONNECTOR_CATEGORIES /
 * clickBehavior），防止目录与实现漂移后“列表里看得到、却加不进来 / 渲染不出”的回归再次出现：
 *  1. 每个分类（含“所有”）列出的类型都在 SYMBOL_DEFS 注册 → ShapePanel defs.find 不落空
 *  2. “所有”分类 = 各分类去重并集，非空
 *  3. 每个形状以其默认尺寸构造 ViewNode 后 nodeToSpecs → createShapeFromSpec 全链路可物化
 *  4. 点击行为契约：形状库 = 添加节点；连线库 = 仅激活样式（不产生节点）
 */
import { describe, expect, it } from 'vitest';
import { SYMBOL_DEFS } from './symbols';
import { nodeToSpecs } from './canvas/specs';
import { createShapeFromSpec } from './canvas/specElements';
import type { ViewNode } from '../bridge/to-view';
import { CATEGORY_MAP, ALL_SHAPE_TYPES, CONNECTOR_CATEGORIES, clickBehavior } from '../components/ShapePanel';

const REGISTERED = new Set(SYMBOL_DEFS.map((d) => d.type));

/** 排除派生页签“所有”后的各形状分类并集 */
const SHAPE_UNION: string[] = [
  ...new Set(
    Object.entries(CATEGORY_MAP)
      .filter(([key]) => key !== 'all')
      .flatMap(([, cat]) => cat.types),
  ),
];
const CONNECTOR_UNION: string[] = [...new Set(Object.values(CONNECTOR_CATEGORIES).flatMap((c) => c.types))];

function viewNodeFor(type: string, def: (typeof SYMBOL_DEFS)[number]): ViewNode {
  return {
    id: `smoke_${type}`,
    type,
    position: { x: 0, y: 0 },
    width: def.defaultWidth,
    height: def.defaultHeight,
    data: { label: 'T', style: def.defaultStyle ? { ...def.defaultStyle } : {} },
  } as unknown as ViewNode;
}

describe('左侧栏形状可添加性冒烟', () => {
  it('每个分类（含“所有”）列出的类型都在注册表存在', () => {
    const allListed = [...new Set(Object.values(CATEGORY_MAP).flatMap((c) => c.types))];
    const missing = allListed.filter((t) => !REGISTERED.has(t));
    expect(missing, `左侧栏引用但 SYMBOL_DEFS 缺失: ${missing.join(', ')}`).toEqual([]);
  });

  it('“所有”分类 = 各分类去重并集，且非空', () => {
    expect(SHAPE_UNION.length).toBeGreaterThan(0);
    // ALL_SHAPE_TYPES 与各非“所有”分类并集完全一致（含顺序），且无重复
    expect(ALL_SHAPE_TYPES).toEqual(SHAPE_UNION);
    expect(new Set(ALL_SHAPE_TYPES).size).toBe(ALL_SHAPE_TYPES.length);
    // CATEGORY_MAP.all 必须引用同一份派生列表，不得被写死为空
    expect(CATEGORY_MAP['all'].types).toEqual(ALL_SHAPE_TYPES);
  });

  it('每个形状 nodeToSpecs 产出 ≥1 个可物化元素', () => {
    const broken: string[] = [];
    const emptyShapes: string[] = [];
    for (const type of SHAPE_UNION) {
      const def = SYMBOL_DEFS.find((d) => d.type === type)!;
      try {
        const draw = nodeToSpecs(viewNodeFor(type, def));
        if (!draw.shapes || draw.shapes.length === 0) {
          emptyShapes.push(type);
          continue;
        }
        for (const spec of draw.shapes) {
          const el = createShapeFromSpec(spec);
          if (!el) {
            broken.push(`${type}(spec.kind=${(spec as any).kind})`);
            break;
          }
        }
      } catch (err) {
        broken.push(`${type}(throw=${err instanceof Error ? err.message : String(err)})`);
      }
    }
    expect(broken, `物化失败/抛异常: ${broken.join(', ')}`).toEqual([]);
    expect(emptyShapes, `产出 0 个 shape: ${emptyShapes.join(', ')}`).toEqual([]);
  });

  it('点击行为契约：形状库添加节点，连线库仅激活', () => {
    expect(clickBehavior('shape')).toBe('add');
    expect(clickBehavior('connector')).toBe('activate');
    // 连线库每个类型都属于“激活”侧：若被当作节点添加会退化成空白矩形
    expect(CONNECTOR_UNION.length).toBeGreaterThan(0);
    // circle 等类型名在形状库与连线库同时出现属正常设计（连线箭头样式 vs 基础圆形节点）；
    // 语义由所在库决定——形状库侧必须仍是可添加、可物化的节点。
    const dual = CONNECTOR_UNION.filter((t) => ALL_SHAPE_TYPES.includes(t));
    for (const t of dual) {
      expect(REGISTERED.has(t), `双命名空间类型 ${t} 形状库侧应在注册表`).toBe(true);
    }
  });
});
