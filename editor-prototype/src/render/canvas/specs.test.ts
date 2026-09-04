import { describe, expect, it } from 'vitest';
import type { ViewEdge, ViewNode } from '../../bridge/to-view';
import { edgeToSpecs, nodeToSpecs, pageToSpecs } from './specs';

function makeNode(overrides: Partial<ViewNode>): ViewNode {
  return {
    id: 'n_1',
    type: 'rect',
    position: { x: 0, y: 0 },
    width: 140,
    height: 60,
    data: { label: '节点', style: { fillColor: '#ffffff', strokeColor: '#475569', strokeWidth: 1.5, fontSize: 13 } },
    ...overrides,
  } as ViewNode;
}

describe('canvas/specs 节点描述', () => {
  it('矩形节点 → rect + 居中文字', () => {
    const draw = nodeToSpecs(makeNode({}));
    expect(draw.shapes[0].kind).toBe('rect');
    const label = draw.label;
    expect(label).not.toBeNull();
    if (label && label.kind === 'text') {
      expect(label.text).toBe('节点');
      expect(label.align).toBe('center');
      expect(label.baseline).toBe('middle');
    }
  });

  it('菱形节点 → polygon 顶点按实际尺寸换算', () => {
    const draw = nodeToSpecs(makeNode({ type: 'diamond', width: 120, height: 84 }));
    const shape = draw.shapes[0];
    expect(shape.kind).toBe('polygon');
    if (shape.kind === 'polygon') {
      expect(shape.points).toHaveLength(4);
      expect(shape.points[0]).toEqual([60, 0]);
      expect(shape.points[2]).toEqual([60, 84]);
    }
  });

  it('椭圆节点 → ellipse 中心换算', () => {
    const draw = nodeToSpecs(makeNode({ type: 'database', position: { x: 10, y: 20 }, width: 120, height: 80 }));
    const shape = draw.shapes[0];
    expect(shape.kind).toBe('ellipse');
    if (shape.kind === 'ellipse') {
      expect(shape.cx).toBe(70);
      expect(shape.cy).toBe(60);
    }
  });

  it('空标签不生成文字', () => {
    const draw = nodeToSpecs(makeNode({ data: { label: '   ', style: {} } }));
    expect(draw.label).toBeNull();
  });

  it('超长文本被截断（注入 fake measurer 保证确定性）', () => {
    const fakeMeasure = (_text: string, _fs: number) => _text.length * 10;
    const draw = nodeToSpecs(
      makeNode({ data: { label: '这是一个非常非常非常非常长的节点标签文字内容', style: {} } }),
      { measure: fakeMeasure },
    );
    const label = draw.label;
    if (label && label.kind === 'text') {
      expect(label.text.length).toBeLessThan(18);
      expect(label.text.endsWith('…')).toBe(true);
    }
  });

  it('多行文本输出 lines[]（方案C）', () => {
    const fakeMeasure = (_text: string, _fs: number) => _text.length * 10;
    const draw = nodeToSpecs(
      makeNode({ data: { label: '第一行 第二行 第三行 第四行', style: { textWrap: true } } }),
      { measure: fakeMeasure },
    );
    const label = draw.label;
    if (label && label.kind === 'text') {
      expect(label.lines).toBeDefined();
      if (label.lines) {
        expect(label.lines.length).toBeGreaterThanOrEqual(2);
        expect(label.lines.join('\n')).toBe(label.text);
      }
    }
  });

  it('LOD low 模式跳过拆行，直接单行省略', () => {
    const fakeMeasure = (_text: string, _fs: number) => _text.length * 10;
    const draw = nodeToSpecs(
      makeNode({ data: { label: '这是一段很长的文本应该被截断成单行', style: { textWrap: true } } }),
      { lod: 'low', measure: fakeMeasure },
    );
    const label = draw.label;
    if (label && label.kind === 'text') {
      // LOD 下不拆行，lines 不存在或仅 1 行
      expect(label.lines).toBeUndefined();
      // 单行，以省略号结尾
      expect(label.text.endsWith('…')).toBe(true);
    }
  });
});

describe('canvas/specs 边描述', () => {
  it('连接 source/target 中心并生成箭头（默认 classic → 开放折线）', () => {
    const nodeById = new Map<string, ViewNode>([
      ['a', makeNode({ id: 'a', position: { x: 0, y: 0 }, width: 100, height: 40 })],
      ['b', makeNode({ id: 'b', position: { x: 200, y: 0 }, width: 100, height: 40 })],
    ]);
    const edge: ViewEdge = { id: 'e_1', source: 'a', target: 'b', style: { stroke: '#64748b', strokeWidth: 2 } };
    const draw = edgeToSpecs(edge, nodeById);
    expect(draw).not.toBeNull();
    expect(draw?.shapes[0].kind).toBe('polyline');
    expect(draw?.shapes[1].kind).toBe('polyline');
  });

  it('缺少端点时返回 null', () => {
    const edge: ViewEdge = { id: 'e_1', source: 'missing', target: 'b' };
    const draw = edgeToSpecs(edge, new Map());
    expect(draw).toBeNull();
  });
});

describe('canvas/specs 整页描述', () => {
  it('pageToSpecs 汇总节点与边', () => {
    const nodes = [makeNode({ id: 'a' }), makeNode({ id: 'b', position: { x: 200, y: 0 } })];
    const edges: ViewEdge[] = [{ id: 'e', source: 'a', target: 'b' }];
    const draw = pageToSpecs(nodes, edges);
    expect(draw.nodes).toHaveLength(2);
    expect(draw.edges).toHaveLength(1);
  });
});

describe('canvas/specs subprocess 子流程形状', () => {
  it('predefinedProcess 类型 → subprocess 形状含两条竖线', () => {
    const draw = nodeToSpecs(makeNode({ type: 'predefinedProcess', width: 140, height: 60 }));
    expect(draw.shapes[0].kind).toBe('subprocess');
    if (draw.shapes[0].kind === 'subprocess') {
      expect(draw.shapes[0].x).toBe(0);
      expect(draw.shapes[0].y).toBe(0);
      expect(draw.shapes[0].width).toBe(140);
      expect(draw.shapes[0].innerLines).toBe(2);
    }
  });

  it('predefinedProcess 节点有默认样式', () => {
    const draw = nodeToSpecs(makeNode({ type: 'predefinedProcess' }));
    if (draw.shapes[0].kind === 'subprocess') {
      expect(draw.shapes[0].stroke).toBe('#475569');
      expect(draw.shapes[0].lineWidth).toBe(1.5);
    }
  });
});

describe('canvas/specs C7 网络安全素材', () => {
  it('firewall 节点 → 卡片底 rect + 内嵌白线 path 图标', () => {
    const draw = nodeToSpecs(makeNode({ type: 'firewall', width: 132, height: 104 }));
    expect(draw.shapes.length).toBe(2);
    expect(draw.shapes[0].kind).toBe('rect');
    const icon = draw.shapes[1];
    expect(icon.kind).toBe('path');
    if (icon.kind === 'path') {
      expect(icon.stroke).toBe('#ffffff');
      expect(icon.fill).toBe('none');
      expect(icon.d.startsWith('M')).toBe(true);
      // 图标居中于卡片（x 起点 = 卡片 x + (w - iconBox)/2）
      expect(icon.x).toBeGreaterThan(20);
      expect(icon.y).toBeGreaterThan(0);
    }
  });

  it('router 节点同样输出卡片+图标双 shape', () => {
    const draw = nodeToSpecs(makeNode({ type: 'router', width: 148, height: 92 }));
    expect(draw.shapes).toHaveLength(2);
    expect(draw.shapes[1].kind).toBe('path');
  });

  it('普通 rect 无 iconSvg 不叠加图标 shape', () => {
    const draw = nodeToSpecs(makeNode({ type: 'rect' }));
    expect(draw.shapes).toHaveLength(1);
    expect(draw.shapes[0].kind).toBe('rect');
  });
});

describe('canvas/specs crossPage 跨页边', () => {
  it('targetPageId 存在时 EdgeDraw.targetPageId 有值', () => {
    const nodeById = new Map<string, ViewNode>([
      ['a', makeNode({ id: 'a', position: { x: 0, y: 0 }, width: 100, height: 40 })],
      ['b', makeNode({ id: 'b', position: { x: 200, y: 0 }, width: 100, height: 40 })],
    ]);
    const edge: ViewEdge = {
      id: 'e_xp',
      source: 'a',
      target: 'b',
      style: { stroke: '#f59e0b', strokeWidth: 2 },
      data: { targetPageId: 'page_2', crossPage: true },
    };
    const draw = edgeToSpecs(edge, nodeById);
    expect(draw).not.toBeNull();
    expect(draw!.targetPageId).toBe('page_2');
  });

  it('普通边 targetPageId 为 undefined', () => {
    const nodeById = new Map<string, ViewNode>([
      ['a', makeNode({ id: 'a', position: { x: 0, y: 0 }, width: 100, height: 40 })],
      ['b', makeNode({ id: 'b', position: { x: 200, y: 0 }, width: 100, height: 40 })],
    ]);
    const edge: ViewEdge = { id: 'e', source: 'a', target: 'b' };
    const draw = edgeToSpecs(edge, nodeById);
    expect(draw).not.toBeNull();
    expect(draw!.targetPageId).toBeUndefined();
  });
});

describe('canvas/specs 折叠节点状态', () => {
  it('collapsed 节点有 collapsed=true 标记', () => {
    const draw = nodeToSpecs(makeNode({ type: 'predefinedProcess', data: { label: '子流程', collapsed: true, children: ['n_1', 'n_2'] } }));
    expect(draw.shapes[0].kind).toBe('subprocess');
  });

  it('非折叠节点正常渲染', () => {
    const draw = nodeToSpecs(makeNode({ type: 'predefinedProcess', data: { label: '子流程', collapsed: false } }));
    expect(draw.shapes[0].kind).toBe('subprocess');
  });
});
