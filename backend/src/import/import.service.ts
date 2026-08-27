import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { parseVisioXml, type VisioShapeMap } from '../import-visio/visio.converter';
import { parseMermaid, type MermaidParseResult } from '../import-mermaid/mermaid.converter';
import { parsePlantUml, type PlantUmlParseResult } from '../import-plantuml/plantuml.converter';
import type { LsdDocument, Node, Edge } from '../../../schema/lsd-schema-v1.0';

export interface ImportResult {
  success: boolean;
  format: string;
  nodeCount: number;
  edgeCount: number;
  lsd?: LsdDocument;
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
   * 处理文件上传导入
   * @param userId 当前用户ID
   * @param fileBuffer 文件 Buffer
   * @param originalName 原始文件名
   * @param mimetype 文件类型
   */
  async importFile(
    userId: string,
    fileBuffer: Buffer,
    originalName: string,
    mimetype: string,
  ): Promise<ImportResult> {
    this.logger.log(`Importing file: ${originalName}, mimetype: ${mimetype}`);
    // 根据扩展名判断格式（提升到外层作用域，供 catch 块使用）
    const ext = path.extname(originalName).toLowerCase() || '.unknown';

    try {

      switch (ext) {
        case '.vsdx':
        case '.vsd':
          return await this.importVisio(fileBuffer, originalName);
        case '.mmd':
        case '.mermaid':
          return await this.importMermaid(fileBuffer.toString('utf-8'));
        case '.puml':
        case '.plantuml':
          return await this.importPlantUml(fileBuffer.toString('utf-8'));
        default:
          throw new BadRequestException(
            `不支持的文件格式: ${ext}。支持: .vsdx, .mmd, .puml`,
          );
      }
    } catch (error) {
      this.logger.error(`Import failed: ${error.message}`);
      return {
        success: false,
        format: ext,
        nodeCount: 0,
        edgeCount: 0,
        error: error.message,
      };
    }
  }

  /**
   * 导入 Visio 文件
   */
  private async importVisio(fileBuffer: Buffer, filename: string): Promise<ImportResult> {
    this.logger.log('Parsing Visio file');

    // Visio .vsdx 是 ZIP 文件，需要解压
    const admZip = require('adm-zip');
    let xmlContent: string;

    try {
      const zip = new admZip(fileBuffer);
      // 尝试读取页面 XML
      const entries = zip.getEntries();
      const pageEntry = entries.find(e => e.entryName.includes('pages') && e.entryName.endsWith('.xml'));
      if (!pageEntry) {
        // 尝试 document.xml
        const docEntry = entries.find(e => e.entryName.includes('document.xml'));
        if (docEntry) {
          xmlContent = docEntry.getData().toString('utf-8');
        } else {
          throw new Error('无法在 .vsdx 中找到页面 XML');
        }
      } else {
        xmlContent = pageEntry.getData().toString('utf-8');
      }
    } catch (err) {
      throw new Error(`Visio 文件解析失败: ${err.message}`);
    }

    const { shapes, edges } = await parseVisioXml(xmlContent, { filename });

    const lsd = this.buildLsdDocument(shapes, edges, filename);
    return {
      success: true,
      format: 'visio',
      nodeCount: shapes.length,
      edgeCount: edges.length,
      lsd,
    };
  }

  /**
   * 导入 Mermaid 文件
   */
  private async importMermaid(content: string): Promise<ImportResult> {
    this.logger.log('Parsing Mermaid code');

    const result = parseMermaid(content);

    const nodes: Node[] = result.nodes.map(n => ({
      id: `n_${n.id}`,
      type: n.type as any,
      x: 100 + Math.random() * 400,
      y: 100 + Math.random() * 300,
      width: 120,
      height: 60,
      label: n.label,
      style: {},
    }));

    const edges: Edge[] = result.edges.map(e => ({
      id: `e_${e.id}`,
      from: `n_${e.from}`,
      to: `n_${e.to}`,
      label: e.label,
      style: {},
      type: e.type as any,
    }));

    const lsd = this.buildLsdDocumentWithNodesEdges(nodes, edges, 'mermaid');
    return {
      success: true,
      format: 'mermaid',
      nodeCount: nodes.length,
      edgeCount: edges.length,
      lsd,
    };
  }

  /**
   * 导入 PlantUML 文件
   */
  private async importPlantUml(content: string): Promise<ImportResult> {
    this.logger.log('Parsing PlantUML code');

    const result = parsePlantUml(content);

    const nodes: Node[] = result.nodes.map(n => ({
      id: `n_${n.id}`,
      type: n.type as any,
      x: 100 + Math.random() * 400,
      y: 100 + Math.random() * 300,
      width: 120,
      height: 60,
      label: n.label,
      style: {},
    }));

    const edges: Edge[] = result.edges.map(e => ({
      id: `e_${e.id}`,
      from: `n_${e.from}`,
      to: `n_${e.to}`,
      label: e.label,
      style: {},
      type: e.type as any,
    }));

    const lsd = this.buildLsdDocumentWithNodesEdges(nodes, edges, 'plantuml');
    return {
      success: true,
      format: 'plantuml',
      nodeCount: nodes.length,
      edgeCount: edges.length,
      lsd,
    };
  }

  /**
   * 从 Visio 结果构建 LS-IR 文档（带坐标）
   */
  private buildLsdDocument(shapes: VisioShapeMap['shapes'], edges: VisioShapeMap['edges'], filename: string): LsdDocument {
    return {
      schemaVersion: '1.0',
      meta: {
        id: `imported_${Date.now()}`,
        name: filename.replace(/\.[^.]+$/, ''),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: [
        {
          id: 'page-1',
          name: '页面 1',
          nodes: shapes.map(s => ({
            id: s.id,
            type: s.type as any,
            x: s.x,
            y: s.y,
            width: s.width,
            height: s.height,
            label: s.label,
            style: {},
          })),
          edges: edges.map(e => ({
            id: e.id,
            from: e.from,
            to: e.to,
            label: e.label,
            style: {},
          })),
        },
      ],
    };
  }

  /**
   * 从节点/边数组构建 LS-IR 文档
   */
  private buildLsdDocumentWithNodesEdges(nodes: Node[], edges: Edge[], format: string): LsdDocument {
    return {
      schemaVersion: '1.0',
      meta: {
        id: `imported_${Date.now()}`,
        name: `导入_${format}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: [
        {
          id: 'page-1',
          name: '页面 1',
          nodes,
          edges,
        },
      ],
    };
  }
}
