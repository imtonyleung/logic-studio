/**
 * C7 · 网络安全叙事示例（examples/netsec/*.lsd）可加载性验证。
 *
 * 守卫目标：
 * 1. 示例文件是合法 .lsd（parseLsdText 零 error，容忍性加载 valid）；
 * 2. 全部节点类型在符号注册表中（zone + internet/firewall/router/switch/server/laptop/phone）；
 * 3. 主渲染（pageToSpecs）能为每个素材节点产出「卡片底 + 白线图标」双层 shape。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLsdText } from '../model/io';
import { hasSymbolDef, symbolDefForType } from './symbols';
import { pageToSpecs } from './canvas/specs';

const NETSEC_DIR = path.resolve(process.cwd(), '..', 'examples', 'netsec');

const EXAMPLES: { file: string; nodes: number; edges: number }[] = [
  { file: '企业网络安全分区架构.lsd', nodes: 14, edges: 9 },
  { file: 'Web 应用网络拓扑.lsd', nodes: 10, edges: 7 },
];

describe('C7 网络安全叙事示例（examples/netsec）', () => {
  for (const { file, nodes, edges } of EXAMPLES) {
    describe(file, () => {
      const fullPath = path.join(NETSEC_DIR, file);
      const text = readFileSync(fullPath, 'utf-8');
      const { document, report } = parseLsdText(text);
      const page = document.pages[0];

      it('示例文件存在且为合法 .lsd（零 error）', () => {
        expect(report.valid).toBe(true);
        expect(report.errors).toEqual([]);
      });

      it('节点/连线数量与规划一致', () => {
        expect(page.nodes.length).toBe(nodes);
        expect(page.edges.length).toBe(edges);
      });

      it('全部节点类型已注册符号定义（zone + C7 素材）', () => {
        for (const n of page.nodes) {
          expect(hasSymbolDef(n.type), `missing symbol def: ${n.type}`).toBe(true);
        }
      });

      it('pageToSpecs 可渲染全部素材节点为「卡片底 + 白线图标」双层', () => {
        const viewNodes = page.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: { x: n.x, y: n.y },
          width: n.width,
          height: n.height,
          data: { label: n.label, style: n.style },
        }));
        const viewEdges = page.edges.map((e) => ({
          id: e.id,
          source: e.from,
          target: e.to,
          style: { stroke: e.style?.strokeColor ?? '#64748b', strokeWidth: e.style?.strokeWidth ?? 2 },
        }));
        const draw = pageToSpecs(viewNodes as never[], viewEdges as never[]);

        expect(draw.nodes.length).toBe(page.nodes.length);
        expect(draw.edges.length).toBe(page.edges.length);

        for (const n of page.nodes) {
          const nodeDraw = draw.nodes.find((d) => d.nodeId === n.id);
          expect(nodeDraw, `missing draw for ${n.id}`).toBeDefined();
          const def = symbolDefForType(n.type);
          if (def.iconSvg) {
            // 素材：卡片底 + 装饰白线图标
            expect(nodeDraw!.shapes.length).toBe(2);
            const icon = nodeDraw!.shapes[1];
            expect(icon.kind).toBe('path');
            expect((icon as { fill?: string }).fill).toBe('none');
            expect((icon as { stroke?: string }).stroke).toBe('#ffffff');
          } else if (n.type === 'zone') {
            // zone：单一虚线容器
            expect(nodeDraw!.shapes.length).toBe(1);
            expect((nodeDraw!.shapes[0] as { dashArray?: string }).dashArray).toBeDefined();
          }
        }
      });
    });
  }
});
