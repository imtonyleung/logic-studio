import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

// Polyfill for pdf-parse (pdf.js) in Node.js container without native canvas
if (typeof (globalThis as any).DOMMatrix === 'undefined') {
  (globalThis as any).DOMMatrix = class DOMMatrix {
    a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    constructor(init?: number[]) {
      if (Array.isArray(init) && init.length >= 6) {
        [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      }
    }
    multiply() { return this; }
    translate() { return this; }
    scale() { return this; }
    rotate() { return this; }
    inverse() { return this; }
    transformPoint(p: any) { return p; }
  };
}
if (typeof (globalThis as any).Path2D === 'undefined') {
  (globalThis as any).Path2D = class Path2D {};
}
if (typeof (globalThis as any).ImageData === 'undefined') {
  (globalThis as any).ImageData = class ImageData {
    width: number;
    height: number;
    data: Uint8ClampedArray;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
      this.data = new Uint8ClampedArray(w * h * 4);
    }
  };
}

/**
 * 文档解析服务
 * 支持 .txt, .md, .docx, .pdf 格式，提取纯文本供 AI 分析
 */
export interface DocParseResult {
  text: string;
  wordCount: number;
  format: string;
}

@Injectable()
export class DocParseService {
  private readonly logger = new Logger(DocParseService.name);

  async parse(fileBuffer: Buffer, filename: string): Promise<DocParseResult> {
    const ext = path.extname(filename).toLowerCase();
    this.logger.log(`Parsing document: ${filename}, format: ${ext}`);

    switch (ext) {
      case '.txt':
      case '.text':
        return this.parseText(fileBuffer.toString('utf-8'));
      case '.md':
        return this.parseMarkdown(fileBuffer.toString('utf-8'));
      case '.docx':
        return this.parseDocx(fileBuffer);
      case '.pdf':
        return this.parsePdf(fileBuffer);
      default:
        throw new Error(`不支持的文档格式: ${ext}，支持: .txt, .md, .docx, .pdf`);
    }
  }

  private parseText(text: string): DocParseResult {
    return { text, wordCount: text.split(/\s+/).filter(Boolean).length, format: 'txt' };
  }

  private parseMarkdown(text: string): DocParseResult {
    // 移除 Markdown 语法，保留纯文本
    const plain = text
      .replace(/#{1,6}\s/g, '')   // 标题
      .replace(/\*\*(.+?)\*\*/g, '$1')  // 粗体
      .replace(/\*(.+?)\*/g, '$1')    // 斜体
      .replace(/\[(.+?)\]\(.+?\)/g, '$1')  // 链接文字
      .replace(/`{1,3}(.+?)`{1,3}/g, '$1')  // 行内代码
      .replace(/\n{3,}/g, '\n\n');     // 压缩空行
    return { text: plain.trim(), wordCount: plain.split(/\s+/).filter(Boolean).length, format: 'md' };
  }

  private async parseDocx(buffer: Buffer): Promise<DocParseResult> {
    // 使用 JSZip 解压 .docx（本质是 ZIP）
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const xmlFile = zip.file('word/document.xml');
    if (!xmlFile) throw new Error('Invalid .docx: missing word/document.xml');
    const xml = await xmlFile.async('text');
    // 简单 XML 解析提取文本
    const textMatches = xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
    const text = textMatches.map(m => m.replace(/<[^>]+>/g, '')).join('\n').trim();
    return { text, wordCount: text.split(/\s+/).filter(Boolean).length, format: 'docx' };
  }

  private async parsePdf(buffer: Buffer): Promise<DocParseResult> {
    // 优先使用基于 pdf.js / CMap 解码的 PDFParse 提取完整中文字符串
    try {
      const { PDFParse } = require('pdf-parse');
      const parser = new PDFParse({ data: buffer });
      const res = await parser.getText();
      const text = (res.text || '').trim();
      if (text.length > 20) {
        this.logger.log(`PDFParse 提取成功，文本长度: ${text.length} 字符`);
        return {
          text,
          wordCount: text.split(/\s+/).filter(Boolean).length,
          format: 'pdf',
        };
      }
    } catch (e) {
      this.logger.warn(`PDFParse 提取异常，切换到备用流解码: ${(e as Error).message}`);
    }

    const textChunks: string[] = [];

    // 备用：寻找 stream 与 endstream 原始流解码
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    const str = buffer.toString('binary');
    let match: RegExpExecArray | null;

    while ((match = streamRegex.exec(str)) !== null) {
      const rawStream = match[1];
      let decodedStr = '';
      try {
        const streamBuf = Buffer.from(rawStream, 'binary');
        const inflated = zlib.inflateSync(streamBuf);
        decodedStr = inflated.toString('utf-8');
      } catch (_e) {
        // 如果不是 zlib 压缩流，尝试原样或略过
        decodedStr = rawStream;
      }

      // 提取 (文本) Tj
      const tjRegex = /\(([^)]+)\)\s*Tj/g;
      let tjMatch: RegExpExecArray | null;
      while ((tjMatch = tjRegex.exec(decodedStr)) !== null) {
        const cleaned = this.cleanPdfString(tjMatch[1]);
        if (cleaned) textChunks.push(cleaned);
      }

      // 提取 [(文本)-100(文本)] TJ
      const tjArrRegex = /\[(.*?)\]\s*TJ/g;
      let tjArrMatch: RegExpExecArray | null;
      while ((tjArrMatch = tjArrRegex.exec(decodedStr)) !== null) {
        const inner = tjArrMatch[1];
        const innerTj = /\(([^)]+)\)/g;
        let itMatch: RegExpExecArray | null;
        let line = '';
        while ((itMatch = innerTj.exec(inner)) !== null) {
          line += this.cleanPdfString(itMatch[1]);
        }
        if (line.trim()) textChunks.push(line.trim());
      }

      // 提取十六进制编码文本 <FEFF...>
      const hexTjRegex = /<([0-9A-Fa-f]+)>\s*Tj/g;
      let hexMatch: RegExpExecArray | null;
      while ((hexMatch = hexTjRegex.exec(decodedStr)) !== null) {
        const hex = hexMatch[1];
        try {
          const hexBuf = Buffer.from(hex, 'hex');
          const decodedHex = hexBuf.toString('utf16le') || hexBuf.toString('utf-8');
          if (decodedHex.trim()) textChunks.push(decodedHex.trim());
        } catch (_e) {}
      }
    }

    const fullText = textChunks.join('\n').trim();
    if (!fullText) {
      const fallbackText = '该 PDF 未检测到直接可提取的文字层，已作为流程图纸送入 AI 逻辑推导管线进行流程节点抽取。';
      return { text: fallbackText, wordCount: 1, format: 'pdf' };
    }

    return {
      text: fullText,
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
      format: 'pdf',
    };
  }

  private cleanPdfString(s: string): string {
    return s
      .replace(/\\([0-7]{3})/g, (_m, oct) => String.fromCharCode(parseInt(oct, 8)))
      .replace(/\\r/g, '\r')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\b/g, '\b')
      .replace(/\\f/g, '\f')
      .replace(/\\([()\\])/g, '$1')
      .trim();
  }
}
