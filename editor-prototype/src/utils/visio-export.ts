/**
 * Visio 导出工具（M7-7.1.7）
 *
 * 将 LsdDocument 导出为 Visio (.vsdx) 文件：
 * - 使用 fflate 创建 ZIP 结构
 * - 生成符合 Visio XML Schema 的内容
 */
import type { LsdDocument, Page, Node, Edge } from '../../../schema/lsd-schema-v1.0';
import { zipSync, strToU8 } from 'fflate';

export interface VisioExportOptions {
  title?: string;
}

/** 将 LSD 节点类型映射到 Visio 形状类型 */
function mapToVisioType(type: string): string {
  const t = type.toLowerCase();
  if (t.includes('decision') || t.includes('diamond')) return 'Dynamic connector';
  if (t.includes('terminator') || t.includes('start') || t.includes('end')) return 'Process';
  if (t.includes('data') || t.includes('database')) return 'Data';
  if (t.includes('document')) return 'Document';
  if (t.includes('manual')) return 'Manual operation';
  if (t.includes('predefined')) return 'Predefined process';
  return 'Process';
}

/** 将 LSD 文档转为 Visio .vsdx ZIP 内容 */
export function buildVsdxContent(doc: LsdDocument, options: VisioExportOptions = {}): Uint8Array {
  const { title = doc.meta.name || 'Logic Studio Diagram' } = options;

  // 收集所有页面数据
  const pages = doc.pages || [{ id: 'page-1', name: 'Page-1', nodes: [], edges: [] }];

  // 生成 [Content_Types].xml
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/visio/document.xml" ContentType="application/vnd.ms-visio.drawing.main+xml"/>
  <Override PartName="/visio/pages/page1.xml" ContentType="application/vnd.ms-visio.page+xml"/>
</Types>`;

  // 生成 _rels/.rels
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="visio/document.xml"/>
</Relationships>`;

  // 生成 document.xml
  const allNodes: Array<{ id: string; type: string; x: number; y: number; width: number; height: number; label: string }> = [];
  const allEdges: Array<{ id: string; from: string; to: string; label?: string }> = [];

  pages.forEach((page, pageIndex) => {
    const pageNodes: any[] = page.nodes || [];
    const pageEdges: any[] = page.edges || [];

    pageNodes.forEach((node, nodeIdx) => {
      allNodes.push({
        id: `Shape_${pageIndex}_${nodeIdx}`,
        type: mapToVisioType(node.type),
        x: node.x || 100,
        y: node.y || 100,
        width: node.width || 100,
        height: node.height || 40,
        label: node.label || node.data?.label || '',
      });
    });

    pageEdges.forEach((edge, edgeIdx) => {
      allEdges.push({
        id: `Connector_${pageIndex}_${edgeIdx}`,
        from: allNodes.find(n => n.id === edge.from)?.id || edge.from,
        to: allNodes.find(n => n.id === edge.to)?.id || edge.to,
        label: edge.label,
      });
    });
  });

  // 生成 document.xml
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<drdw xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/types" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <documentProps bookViewActiveTab="0" bookViewOtherWindows="false" createdVersion="12.0" drawingResizeType="2" pagesPerPage="1" paperWidth="11.0" paperHeight="8.5" drawingScaleType="0" drawingScale="1" drawingScaleOffset="0" printScale="100" printCentered="false" fitToPage="false" drawingResizeShapeOutline="true" drawingResizeShapeSize="true"/>
  <shapes>
    ${allNodes.map(n => `<shape ID="${n.id}" nameU="${n.type}" text="&quot;${n.label || ''}&quot;" pinX="${n.x / 72}" pinY="${n.y / 72}" swatchID="0">
      <cellx NAME="Width" IX="0" SI="Inches" V="${n.width / 72}" F="" N="" U="" Ref=""/>
      <cellx NAME="Height" IX="1" SI="Inches" V="${n.height / 72}" F="" N="" U="" Ref=""/>
    </shape>`).join('\n    ')}
  </shapes>
  <connects>
    ${allEdges.map(e => `<connect ID="${e.id}" nameU="" cellID="0" shapeID="${e.from}" cellID2="0" shapeID2="${e.to}"/>`).join('\n    ')}
  </connects>
  <masterShp href="#Process"/>
  <masterShp href="#Decision"/>
  <masterShp href="#Terminator"/>
</drdw>`;

  // 生成 page1.xml
  const pageXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<pg xmlns="http://schemas.microsoft.com/office/visio/2012/main" nameU="Page-1" pgSzW="11.0" pgSzH="8.5" pgSzOrient="0" pgFitMode="0" viewScale="1" viewX="0" viewY="0" viewW="11.0" viewH="8.5">
  <sheetLinks>
    <sheetLk nameU="Page-1" ID="0"/>
  </sheetLinks>
  ${allNodes.map((n, i) => `<shape ID="${i + 1}" nameU="${n.type}" txt="&quot;${n.label || ''}&quot;">
    <cellx NAME="PinX" IX="0" SI="Inches" V="${n.x / 72}" F="" N="" U="" Ref=""/>
    <cellx NAME="PinY" IX="1" SI="Inches" V="${n.y / 72}" F="" N="" U="" Ref=""/>
    <cellx NAME="Width" IX="2" SI="Inches" V="${n.width / 72}" F="" N="" U="" Ref=""/>
    <cellx NAME="Height" IX="3" SI="Inches" V="${n.height / 72}" F="" N="" U="" Ref=""/>
  </shape>`).join('\n    ')}
  ${allEdges.map((e, i) => `<connect ID="${i + 100}" nameU="" cellID="0" shapeID="${e.from}" cellID2="0" shapeID2="${e.to}"/>`).join('\n    ')}
</pg>`;

  // 生成 Visio 关系文件
  const visioRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.microsoft.com/office/2006/relationships/mso-drawing" Target="pages/page1.xml"/>
</Relationships>`;

  const pageRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

  // 创建 ZIP 内容
  const files: Record<string, string> = {
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': rels,
    'visio/document.xml': documentXml,
    'visio/_rels/document.xml.rels': visioRels,
    'visio/pages/page1.xml': pageXml,
    'visio/pages/_rels/page1.xml.rels': pageRels,
  };

  const zipData: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    zipData[path] = strToU8(content);
  }

  return zipSync(zipData);
}

/** 下载 Visio 文件 */
export function downloadVsdx(doc: LsdDocument, options: VisioExportOptions = {}): void {
  const content = buildVsdxContent(doc, options);
  const filename = (options.title || doc.meta.name || 'diagram').replace(/\s+/g, '_') + '.vsdx';
  const blob = new Blob([content], { type: 'application/vnd.ms-visio.drawing' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
