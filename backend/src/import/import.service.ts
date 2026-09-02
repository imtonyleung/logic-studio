import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import { parseVisioXml, type VisioShapeMap } from '../import-visio/visio.converter';
import { parseMermaid, type MermaidParseResult } from '../import-mermaid/mermaid.converter';
import { parsePlantUml, type PlantUmlParseResult } from '../import-plantuml/plantuml.converter';

export interface FrontendNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: { label: string; style: Record<string, unknown> };
  width?: number;
  height?: number;
}

export interface FrontendEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface ImportResult {
  success: boolean;
  format: string;
  title: string;
  nodeCount: number;
  edgeCount: number;
  nodes: FrontendNode[];
  edges: FrontendEdge[];
  error?: string;
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);
  private readonly uploadsDir: string;

  constructor(private configService: ConfigService) {
    this.uploadsDir = configService.get('UPLOADS_DIR', path.join(process.cwd(), 'uploads'));
  }

  /**
   * 处理文件上传导入 — 返回前端可直接使用的 { nodes, edges, title } 格式
   */
  async importFile(
    userId: string,
    fileBuffer: Buffer,
    originalName: string,
    mimetype: string,
  ): Promise<ImportResult> {
    this.logger.log(`Importing file: ${originalName}, mimetype: ${mimetype}`);
    const ext = path.extname(originalName).toLowerCase() || '.unknown';

    try {
      switch (ext) {
        case '.vsdx':
        case '.vsd': {
          const admZip = require('adm-zip');
          let xmlContent: string;
          try {
            const zip = new admZip(fileBuffer);
            const entries = zip.getEntries();
            const pageEntry = entries.find((e: any) => e.entryName.includes('pages') && e.entryName.endsWith('.xml'));
            if (!pageEntry) {
              const docEntry = entries.find((e: any) => e.entryName.includes('document.xml'));
              if (docEntry) {
                xmlContent = docEntry.getData().toString('utf-8');
              } else {
                throw new Error('无法在 .vsdx 中找到页面 XML');
              }
            } else {
              xmlContent = pageEntry.getData().toString('utf-8');
            }
          } catch (err: any) {
            throw new Error(`Visio 文件解析失败: ${err.message}`);
          }
          const { shapes, edges } = await parseVisioXml(xmlContent, { filename: originalName });
          const nodes: FrontendNode[] = shapes.map((s) => ({
            id: s.id,
            type: s.type,
            position: { x: s.x, y: s.y },
            data: { label: s.label, style: {} },
            width: s.width,
            height: s.height,
          }));
          const edgeList: FrontendEdge[] = edges.map((e) => ({
            id: e.id,
            source: e.from,
            target: e.to,
            label: e.label,
          }));
          return {
            success: true,
            format: 'visio',
            title: originalName.replace(/\.[^.]+$/, ''),
            nodeCount: nodes.length,
            edgeCount: edgeList.length,
            nodes,
            edges: edgeList,
          };
        }
        case '.mmd':
        case '.mermaid':
          return this.parseMermaidResult(parseMermaid(fileBuffer.toString('utf-8')), originalName);
        case '.puml':
        case '.plantuml':
          return this.parsePlantUmlResult(parsePlantUml(fileBuffer.toString('utf-8')), originalName);
        default:
          throw new BadRequestException(
            `不支持的文件格式: ${ext}。支持: .vsdx, .mmd, .puml`,
          );
      }
    } catch (error: any) {
      this.logger.error(`Import failed: ${error.message}`);
      return {
        success: false,
        format: ext,
        title: '',
        nodeCount: 0,
        edgeCount: 0,
        nodes: [],
        edges: [],
        error: error.message,
      };
    }
  }

  private parseMermaidResult(result: MermaidParseResult, filename: string): ImportResult {
    const nodes: FrontendNode[] = result.nodes.map((n) => ({
      id: `n_${n.id}`,
      type: n.type,
      position: { x: 100 + Math.random() * 400, y: 100 + Math.random() * 300 },
      data: { label: n.label, style: {} },
      width: 120,
      height: 60,
    }));
    const edgeList: FrontendEdge[] = result.edges.map((e) => ({
      id: `e_${e.id}`,
      source: `n_${e.from}`,
      target: `n_${e.to}`,
      label: e.label,
    }));
    return {
      success: true,
      format: 'mermaid',
      title: filename.replace(/\.[^.]+$/, ''),
      nodeCount: nodes.length,
      edgeCount: edgeList.length,
      nodes,
      edges: edgeList,
    };
  }

  private parsePlantUmlResult(result: PlantUmlParseResult, filename: string): ImportResult {
    const nodes: FrontendNode[] = result.nodes.map((n) => ({
      id: `n_${n.id}`,
      type: n.type,
      position: { x: 100 + Math.random() * 400, y: 100 + Math.random() * 300 },
      data: { label: n.label, style: {} },
      width: 120,
      height: 60,
    }));
    const edgeList: FrontendEdge[] = result.edges.map((e) => ({
      id: `e_${e.id}`,
      source: `n_${e.from}`,
      target: `n_${e.to}`,
      label: e.label,
    }));
    return {
      success: true,
      format: 'plantuml',
      title: filename.replace(/\.[^.]+$/, ''),
      nodeCount: nodes.length,
      edgeCount: edgeList.length,
      nodes,
      edges: edgeList,
    };
  }
}
