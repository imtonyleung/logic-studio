/**
 * Word 导出工具（M7-7.1.3）
 *
 * 将 LsdDocument 导出为 Word (.docx) 文档：
 * - 每个页面包含标题、节点表格和连线列表
 * - 使用 docx 库生成标准 .docx
 */
import type { LsdDocument, Page } from '../../../schema/lsd-schema-v1.0';
import {
  Document, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, HeadingLevel, BorderStyle, Packer,
} from 'docx';

export interface WordExportOptions {
  title?: string;
}

/** 创建单元格边框 */
function border() {
  return { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
}

function cellBorders() {
  return { top: border(), bottom: border(), left: border(), right: border() };
}

/** 将节点列表转为表格行 */
function nodesToTableRows(nodes: any[]): TableRow[] {
  return nodes.map(node => new TableRow({
    children: [
      new TableCell({
        borders: cellBorders(),
        width: { size: 25, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ children: [new TextRun({ text: node.id || '', size: 18 })] })],
      }),
      new TableCell({
        borders: cellBorders(),
        width: { size: 35, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ children: [new TextRun({ text: node.label || node.data?.label || '', size: 18 })] })],
      }),
      new TableCell({
        borders: cellBorders(),
        width: { size: 20, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ children: [new TextRun({ text: node.type || 'process', size: 18 })] })],
      }),
      new TableCell({
        borders: cellBorders(),
        width: { size: 20, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ children: [new TextRun({ text: `${node.x ?? 0}, ${node.y ?? 0}`, size: 18 })] })],
      }),
    ],
  }));
}

/** 将连线列表转为段落 */
function edgesToParagraphs(edges: any[]): Paragraph[] {
  return edges.map(edge => new Paragraph({
    children: [
      new TextRun({ text: `${edge.from || ''} → ${edge.to || ''}`, bold: true, size: 20 }),
      new TextRun({ text: edge.label ? ` [${edge.label}]` : '', size: 20 }),
    ],
    spacing: { after: 100 },
  }));
}

/** 生成 Word 文档二进制 */
export async function buildWordDoc(doc: LsdDocument, options: WordExportOptions = {}): Promise<Blob> {
  const { title = doc.meta.name || 'Logic Studio Document' } = options;

  const children: any[] = [
    new Paragraph({
      children: [new TextRun({ text: title, bold: true, size: 36 })],
      heading: HeadingLevel.TITLE,
      spacing: { after: 400 },
    }),
  ];

  for (const page of doc.pages) {
    // 页面标题
    children.push(
      new Paragraph({
        children: [new TextRun({ text: `页面：${page.name || '未命名'}`, bold: true, size: 28 })],
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 200, after: 200 },
      }),
    );

    // 节点表格
    if (page.nodes?.length > 0) {
      children.push(new Paragraph({
        children: [new TextRun({ text: '节点列表', bold: true, size: 22 })],
        spacing: { before: 100 },
      }));
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: ['ID', '标签', '类型', '位置'].map(h =>
                new TableCell({
                  borders: cellBorders(),
                  shading: { fill: 'E2E8F0' },
                  children: [new Paragraph({
                    children: [new TextRun({ text: h, bold: true, size: 18 })],
                    alignment: AlignmentType.CENTER,
                  })],
                  width: {
                    size: [25, 35, 20, 20][['ID', '标签', '类型', '位置'].indexOf(h)],
                    type: WidthType.PERCENTAGE,
                  },
                }),
              ),
            }),
            ...nodesToTableRows(page.nodes),
          ],
        }),
      );
    }

    // 连线列表
    if (page.edges?.length > 0) {
      children.push(new Paragraph({
        children: [new TextRun({ text: '连线列表', bold: true, size: 22 })],
        spacing: { before: 100 },
      }));
      children.push(...edgesToParagraphs(page.edges));
    }

    // 分页（最后一页除外）
    if (page !== doc.pages[doc.pages.length - 1]) {
      children.push(new Paragraph({ children: [], pageBreakBefore: true }));
    }
  }

  const docx = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(docx);
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** 下载 Word 文档 */
export function downloadWord(doc: LsdDocument, options: WordExportOptions = {}): void {
  buildWordDoc(doc, options).then(blob => {
    const filename = (options.title || doc.meta.name || 'document').replace(/\s+/g, '_') + '.docx';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  });
}
