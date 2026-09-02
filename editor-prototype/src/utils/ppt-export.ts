/**
 * PPT 导出工具（M7-7.1.3）
 *
 * 将 LsdDocument 导出为 PowerPoint (.pptx) 文件：
 * - 每个页面一张幻灯片
 * - 节点用形状表示，连线用箭头
 */
import type { LsdDocument, Page } from '../../../schema/lsd-schema-v1.0';
import PptxGenJS from 'pptxgenjs';

export interface PptExportOptions {
  title?: string;
  layout?: 'landscape' | 'portrait';
}

// 颜色映射表
const SHAPE_COLORS: Record<string, { fill: string; stroke: string }> = {
  process: { fill: 'E3F2FD', stroke: '1976D2' },
  terminator: { fill: 'E8F5E9', stroke: '388E3C' },
  decision: { fill: 'FFF8E1', stroke: 'F57C00' },
  input: { fill: 'F3E5F5', stroke: '7B1FA2' },
  output: { fill: 'E0F7FA', stroke: '00838F' },
  default: { fill: 'FFFFFF', stroke: '607D8B' },
};

const SHAPE_TYPES: Record<string, string> = {
  process: 'rect',
  terminator: 'ellipse',
  decision: 'triangle',
  input: 'rect',
  output: 'rect',
  default: 'rect',
};

/** 将 LSD 文档转为 PPT 二进制 */
export async function buildPptxDoc(doc: LsdDocument, options: PptExportOptions = {}): Promise<Blob> {
  const { title = doc.meta.name || 'Logic Studio Presentation', layout = 'landscape' } = options;

  const pptx = new PptxGenJS();
  pptx.title = title;
  pptx.author = 'Logic Studio';
  pptx.subject = 'Flowchart Export';

  // 设置演示文稿比例
  const isLandscape = layout === 'landscape';
  pptx.defineLayout({ name: 'CUSTOM', width: isLandscape ? 10 : 7.5, height: isLandscape ? 5.625 : 10 });
  pptx.layout = 'CUSTOM';

  for (const page of doc.pages) {
    const slide = pptx.addSlide();
    slide.addText(title, { x: 0.5, y: 0.2, w: 9, h: 0.5, fontSize: 24, bold: true, color: '333333' });
    slide.addText(page.name || '页面', { x: 0.5, y: 0.65, w: 9, h: 0.3, fontSize: 12, color: '666666' });

    // 画布区域
    slide.addShape(pptx.ShapeType.rect, { x: 0.3, y: 1.0, w: 9.4, h: 4.2, fill: { color: 'F5F5F5' }, line: { color: 'E0E0E0', width: 1 } });

    // 布局节点（简单网格布局）
    const nodes = page.nodes || [];
    const cols = Math.ceil(Math.sqrt(nodes.length));
    const rows = Math.ceil(nodes.length / cols);
    const cellW = 8.8 / cols;
    const cellH = 3.8 / Math.max(rows, 1);

    nodes.forEach((node: any, idx: number) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 0.5 + col * cellW;
      const y = 1.1 + row * cellH;
      const colorSet = SHAPE_COLORS[node.type] || SHAPE_COLORS.default;
      const shapeType = SHAPE_TYPES[node.type] || 'rect';

      const shapeOpts: any = {
        x, y, w: Math.min(cellW * 0.85, 2.5), h: Math.min(cellH * 0.6, 0.8),
        fill: { color: colorSet.fill }, line: { color: colorSet.stroke, width: 2 },
      };

      // 添加形状
      if (shapeType === 'ellipse') {
        slide.addShape(pptx.ShapeType.ellipse, shapeOpts);
      } else if (shapeType === 'triangle') {
        slide.addShape(pptx.ShapeType.triangle, shapeOpts);
      } else {
        slide.addShape(pptx.ShapeType.rect, shapeOpts);
      }

      // 添加文本
      const label = node.label || node.data?.label || '';
      slide.addText(label, {
        x, y: y + Math.min(cellH * 0.6, 0.8) / 2 - 0.15, w: Math.min(cellW * 0.85, 2.5), h: 0.3,
        fontSize: 10, align: 'center', valign: 'middle', color: '333333',
      });
    });

    // 添加图例
    if (nodes.length > 0) {
      const legendY = 5.2;
      slide.addText('图例：', { x: 0.5, y: legendY, w: 1, h: 0.3, fontSize: 9, color: '666666' });
      const usedTypes = [...new Set(nodes.map((n: any) => n.type))];
      usedTypes.slice(0, 4).forEach((type: string, i: number) => {
        const colorSet = SHAPE_COLORS[type] || SHAPE_COLORS.default;
        slide.addShape(pptx.ShapeType.rect, {
          x: 1.0 + i * 1.8, y: legendY + 0.05, w: 0.3, h: 0.2,
          fill: { color: colorSet.fill }, line: { color: colorSet.stroke, width: 1 },
        });
        slide.addText(type || '', { x: 1.4 + i * 1.8, y: legendY, w: 1, h: 0.3, fontSize: 8, color: '666666' });
      });
    }
  }

  const buf = await pptx.write({ outputType: 'arraybuffer' }) as ArrayBuffer;
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

/** 下载 PPT 文件 */
export function downloadPptx(doc: LsdDocument, options: PptExportOptions = {}): void {
  buildPptxDoc(doc, options).then(blob => {
    const filename = (options.title || doc.meta.name || 'presentation').replace(/\s+/g, '_') + '.pptx';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  });
}
