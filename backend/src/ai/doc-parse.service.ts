import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 文档解析服务
 * 支持 .txt, .md, .docx 格式，提取纯文本供 AI 分析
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
      default:
        throw new Error(`不支持的文档格式: ${ext}，支持: .txt, .md, .docx`);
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
}
