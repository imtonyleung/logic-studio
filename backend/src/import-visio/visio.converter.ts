import { Logger } from '@nestjs/common';

/**
 * Visio → LSD 转换器
 *
 * 解析 .vsdx 文件中的 XML（ZIP 结构），提取形状、文本、连接关系，
 * 映射到 LS-IR Node/Edge 模型。
 *
 * Visio 文件结构：
 *   - [Content_Types].xml
 *   - visio/document.xml    ← 主要页面内容
 *   - visio/pages/page1.xml ← 页面节点和连接
 *   - visio/shapes/*.xml    ← 形状定义
 */

export interface VisioParseOptions {
  /** 文件名，用于推断 shape 类型 */
  filename?: string;
}

export interface VisioNode {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  customData?: Record<string, unknown>;
}

export interface VisioEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface VisioShapeMap {
  shapes: VisioNode[];
  edges: VisioEdge[];
}

const logger = new Logger('VisioConverter');

/**
 * 从 Visio stencil 类型名称映射到 LS-IR NodeType
 */
function mapVisioShapeToNodeType(shapeType: string): string {
  const lower = shapeType.toLowerCase();
  if (lower.includes('process') || lower.includes('textbox')) return 'process';
  if (lower.includes('decision') || lower.includes('diamond')) return 'decision';
  if (lower.includes('terminator') || lower.includes('start') || lower.includes('end')) return 'terminator';
  if (lower.includes('data') || lower.includes('database')) return 'database';
  if (lower.includes('document')) return 'document';
  if (lower.includes('manual')) return 'manualOperation';
  if (lower.includes('predefined')) return 'predefinedProcess';
  return 'process'; // default
}

/**
 * 从 document.xml 中提取页面 XML 内容
 * 注意：.vsdx 是 ZIP 文件，需要先解压
 */
export async function parseVisioXml(xmlContent: string, options: VisioParseOptions = {}): Promise<VisioShapeMap> {
  logger.log(`Parsing Visio XML, length: ${xmlContent.length}`);

  const shapes: VisioNode[] = [];
  const edges: VisioEdge[] = [];

  // 提取所有 Shape 元素
  const shapeRegex = /<\w*:Shape[^>]*>([\s\S]*?)<\/\w*:Shape>/g;
  let shapeMatch;

  while ((shapeMatch = shapeRegex.exec(xmlContent)) !== null) {
    const shapeXml = shapeMatch[1];
    const shapeId = extractAttr(shapeMatch[0], 'ShapeID') || `shape_${shapes.length}`;
    const text = extractText(shapeXml);
    const pinX = parseFloat(extractAttr(shapeXml, 'PinX') || '0');
    const pinY = parseFloat(extractAttr(shapeXml, 'PinY') || '0');
    const width = parseFloat(extractAttr(shapeXml, 'Width') || '100');
    const height = parseFloat(extractAttr(shapeXml, 'Height') || '50');

    // 计算画布坐标（Visio 中心点转为左上角）
    const x = pinX - width / 2;
    const y = -(pinY + height / 2); // Visio Y 轴向上，LS-IR Y 轴向下

    // 尝试推断形状类型
    const shapeTypeEl = extractTagContent(shapeXml, 'Type');
    const nodeType = mapVisioShapeToNodeType(shapeTypeEl || 'process');

    shapes.push({
      id: `n_${shapeId}`,
      type: nodeType as any,
      x,
      y,
      width,
      height,
      label: text || '未命名',
    });
  }

  // 提取连接关系
  const connectRegex = /<\w*:Connect[^>]*Src="([^"]*)"[^>]*/g;
  let connectMatch;
  let edgeIndex = 0;

  while ((connectMatch = connectRegex.exec(xmlContent)) !== null) {
    const fromShapeId = connectMatch[1];
    // 查找对应的目标
    const toMatch = xmlContent.substring(connectMatch.index).match(/Tgt="([^"]*)"/);
    if (toMatch) {
      edges.push({
        id: `e_${edgeIndex++}`,
        from: `n_${fromShapeId}`,
        to: `n_${toMatch[1]}`,
      });
    }
  }

  // 也尝试从 LineSheet 提取连接
  const lineSheetRegex = /<\w*:LineSheet[^>]*>([\s\S]*?)<\/\w*:LineSheet>/g;
  let lineMatch;
  while ((lineMatch = lineSheetRegex.exec(xmlContent)) !== null) {
    const lineXml = lineMatch[1];
    const fromId = extractAttr(lineXml, 'FromSheet');
    const toId = extractAttr(lineXml, 'ToSheet');
    const edgeLabel = extractAttr(lineXml, 'Text');
    if (fromId && toId) {
      edges.push({
        id: `e_${edgeIndex++}`,
        from: `n_${fromId}`,
        to: `n_${toId}`,
        label: edgeLabel || undefined,
      });
    }
  }

  logger.log(`Parsed ${shapes.length} shapes, ${edges.length} edges`);
  return { shapes, edges };
}

function extractAttr(xml: string, attrName: string): string {
  const regex = new RegExp(`${attrName}="([^"]*)"`, 'i');
  const match = xml.match(regex);
  return match ? match[1] : '';
}

function extractTagContent(xml: string, tagName: string): string {
  const regex = new RegExp(`<\\w*:${tagName}[^>]*>([^<]*)`, 'i');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

function extractText(xml: string): string {
  // 优先从 Text 标签提取
  const textMatch = xml.match(/<\w*:Text[^>]*>([\s\S]*?)<\/\w*:Text>/i);
  if (textMatch) {
    return textMatch[1].replace(/<[^>]+>/g, '').trim();
  }
  // 其次从 Paragraph 提取
  const paraMatch = xml.match(/<\w*:Paragraph[^>]*>([\s\S]*?)<\/\w*:Paragraph>/i);
  if (paraMatch) {
    return paraMatch[1].replace(/<[^>]+>/g, '').trim();
  }
  return '';
}
