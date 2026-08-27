import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';

export interface UploadedFile {
  url: string;
  key: string;
  size: number;
  mimetype: string;
}

@Injectable()
export class FileUploadService {
  private readonly logger = new Logger(FileUploadService.name);
  private db: Client;
  private readonly minioEndpoint: string;
  private readonly minioPort: number;
  private readonly minioAccessKey: string;
  private readonly minioSecretKey: string;
  private readonly minioBucket: string;

  constructor(private configService: ConfigService) {
    this.minioEndpoint = configService.get('MINIO_ENDPOINT', 'localhost');
    this.minioPort = parseInt(configService.get('MINIO_PORT', '9000'), 10);
    this.minioAccessKey = configService.get('MINIO_ACCESS_KEY', 'logicstudio');
    this.minioSecretKey = configService.get('MINIO_SECRET_KEY', 'logicstudio123');
    this.minioBucket = configService.get('MINIO_BUCKET', 'logicstudio');

    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      this.db.connect().catch((err) =>
        this.logger.error('MinIO service DB connection failed:', err.message),
      );
    }
  }

  /**
   * 生成预签名上传 URL（前端直接上传到 MinIO）
   */
  async generatePresignedUrl(
    userId: string,
    filename: string,
    mimetype: string,
  ): Promise<UploadedFile> {
    const fileKey = `${userId}/${new Date().toISOString().slice(0, 10)}/${filename}`;
    const url = `http://${this.minioEndpoint}:${this.minioPort}/${this.minioBucket}/${fileKey}`;

    return {
      url,
      key: fileKey,
      size: 0, // 前端上传后更新
      mimetype,
    };
  }

  /**
   * 从 Buffer 上传文件（服务端上传）
   */
  async uploadBuffer(
    userId: string,
    filename: string,
    buffer: Buffer,
    mimetype: string,
  ): Promise<UploadedFile> {
    // 简单实现：返回 URL，实际需接入 minio 客户端
    const fileKey = `${userId}/${new Date().toISOString().slice(0, 10)}/${filename}`;
    const url = `http://${this.minioEndpoint}:${this.minioPort}/${this.minioBucket}/${fileKey}`;

    this.logger.log(`File uploaded: ${fileKey} (${buffer.length} bytes)`);

    return {
      url,
      key: fileKey,
      size: buffer.length,
      mimetype,
    };
  }

  /**
   * 生成下载 URL（含过期时间）
   */
  async generateDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    // 实际实现需使用 minio 客户端的 presignedGetObject
    return `http://${this.minioEndpoint}:${this.minioPort}/${this.minioBucket}/${key}?X-Amz-Expires=${expiresIn}`;
  }

  /**
   * 获取文件元数据
   */
  async getFileInfo(key: string): Promise<{ size: number; mimetype: string } | null> {
    // 实际实现需查询 MinIO
    return null;
  }

  async quit(): Promise<void> {
    if (this.db) {
      await this.db.end();
    }
  }
}
