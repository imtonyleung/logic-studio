import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as MinioClient } from 'minio';

export interface UploadedFile {
  url: string;
  key: string;
  size: number;
  mimetype: string;
}

/**
 * MinIO 文件上传服务（真实现，接入 minio SDK）
 *
 * 架构要点：
 * - 服务端操作（putObject/statObject/removeObject/ensureBucket）走内部端点
 *   MINIO_ENDPOINT（compose 内网名 minio:9000）。
 * - 给浏览器的预签名 URL（presign PUT/GET）必须以「公网可达端点」生成，
 *   否则浏览器拿到的 URL host 是容器内网名。生产请配置 MINIO_PUBLIC_ENDPOINT，
 *   例如 https://files.your-domain.com（经 Cloudflare Tunnel / 宿主 nginx 反代到 MinIO）。
 */
@Injectable()
export class FileUploadService implements OnModuleInit {
  private readonly logger = new Logger(FileUploadService.name);

  private readonly internal: MinioClient; // 服务端操作（容器内网）
  private readonly publicForPresign: MinioClient | null; // 公网 presign（若配置了公网端点）
  private readonly minioBucket: string;
  private readonly publicEndpoint?: URL;

  constructor(private configService: ConfigService) {
    const endpoint = configService.get('MINIO_ENDPOINT', 'minio');
    const port = parseInt(configService.get('MINIO_PORT', '9000'), 10);
    const useSSL = configService.get('MINIO_USE_SSL', 'false') === 'true';
    const accessKey = configService.get('MINIO_ACCESS_KEY', '');
    const secretKey = configService.get('MINIO_SECRET_KEY', '');
    this.minioBucket = configService.get('MINIO_BUCKET', 'logicstudio');

    this.internal = new MinioClient({
      endPoint: endpoint,
      port,
      useSSL,
      accessKey,
      secretKey,
    });

    // 公网 presign 端点（可选）：浏览器可达的 MinIO 地址
    const publicRaw = configService.get<string>('MINIO_PUBLIC_ENDPOINT', '');
    if (publicRaw) {
      const u = new URL(publicRaw);
      this.publicEndpoint = u;
      const publicUseSSL = u.protocol === 'https:';
      this.publicForPresign = new MinioClient({
        endPoint: u.hostname,
        port: u.port ? parseInt(u.port, 10) : publicUseSSL ? 443 : 80,
        useSSL: publicUseSSL,
        accessKey,
        secretKey,
      });
    } else {
      this.publicEndpoint = undefined;
      this.publicForPresign = null;
      this.logger.warn(
        'MINIO_PUBLIC_ENDPOINT 未配置：预签名 URL 将指向内部端点，浏览器无法直接访问。生产部署请配置公网端点。',
      );
    }
  }

  async onModuleInit(): Promise<void> {
    await this.ensureBucket();
  }

  /** 确保 bucket 存在（幂等） */
  private async ensureBucket(): Promise<void> {
    try {
      const exists = await this.internal.bucketExists(this.minioBucket);
      if (!exists) {
        await this.internal.makeBucket(this.minioBucket);
        this.logger.log(`MinIO bucket created: ${this.minioBucket}`);
      }
    } catch (err: any) {
      this.logger.error(`ensureBucket failed: ${err?.message ?? err}`);
    }
  }

  /** 生成预签名 PUT URL（前端直传） */
  async generatePresignedUrl(
    userId: string,
    filename: string,
    mimetype: string,
    expiresIn = 24 * 3600,
  ): Promise<UploadedFile> {
    const fileKey = this.buildKey(userId, filename);
    const client = this.publicForPresign ?? this.internal;
    const url = await client.presignedPutObject(this.minioBucket, fileKey, expiresIn);
    this.logger.log(`presign PUT: ${fileKey}`);
    return { url, key: fileKey, size: 0, mimetype: mimetype || 'application/octet-stream' };
  }

  /** 服务端上传（Buffer） */
  async uploadBuffer(
    userId: string,
    filename: string,
    buffer: Buffer,
    mimetype: string,
  ): Promise<UploadedFile> {
    const fileKey = this.buildKey(userId, filename);
    await this.internal.putObject(this.minioBucket, fileKey, buffer, buffer.length, {
      'Content-Type': mimetype || 'application/octet-stream',
    });
    const url = await this.publicObjectUrl(fileKey);
    this.logger.log(`File uploaded: ${fileKey} (${buffer.length} bytes)`);
    return { url, key: fileKey, size: buffer.length, mimetype };
  }

  /** 生成下载 URL（预签名 GET，含过期时间） */
  async generateDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    const client = this.publicForPresign ?? this.internal;
    const url = await client.presignedGetObject(this.minioBucket, key, expiresIn);
    return url;
  }

  /** 删除文件 */
  async deleteFile(key: string): Promise<void> {
    await this.internal.removeObject(this.minioBucket, key);
    this.logger.log(`File deleted: ${key}`);
  }

  /** 获取文件元数据 */
  async getFileInfo(key: string): Promise<{ size: number; mimetype: string } | null> {
    try {
      const stat = await this.internal.statObject(this.minioBucket, key);
      const headers = stat.metaData ?? {};
      return {
        size: stat.size,
        mimetype: (headers['content-type'] as string) || 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }

  /** 供下载用的对象公网 URL（持久链接，配合 nginx/Tunnel 反代） */
  private async publicObjectUrl(key: string): Promise<string> {
    // 优先给浏览器可访问的 presign URL（公网或内部端点的兜底）
    const client = this.publicForPresign ?? this.internal;
    return client.presignedGetObject(this.minioBucket, key, 24 * 3600);
  }

  private buildKey(userId: string, filename: string): string {
    const safeName = filename.replace(/[^\w.\-@\u4e00-\u9fa5]/g, '_');
    return `${userId}/${new Date().toISOString().slice(0, 10)}/${safeName}`;
  }
}
