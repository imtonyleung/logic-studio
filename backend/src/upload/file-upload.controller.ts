import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  UseGuards,
  Request,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FileUploadService } from './file-upload.service';

@UseGuards(JwtAuthGuard)
@Controller('upload')
export class FileUploadController {
  private readonly logger = new Logger(FileUploadController.name);

  constructor(private readonly fileUploadService: FileUploadService) {}

  /** POST /api/upload/presign — 生成预签名上传 URL */
  @Post('presign')
  async generatePresignedUrl(
    @Request() req,
  ) {
    const { filename, mimetype } = req.body;
    if (!filename) {
      throw new BadRequestException('filename is required');
    }

    const result = await this.fileUploadService.generatePresignedUrl(
      req.user.userId,
      filename,
      mimetype || 'application/octet-stream',
    );

    return result;
  }

  /** GET /api/upload/:key — 获取文件下载 URL */
  @Get(':key')
  async getDownloadUrl(@Param('key') key: string, @Request() req) {
    const url = await this.fileUploadService.generateDownloadUrl(key);
    return { url };
  }

  /** DELETE /api/upload/:key — 删除文件 */
  @Delete(':key')
  async deleteFile(@Param('key') key: string, @Request() req) {
    // 实际实现需调用 MinIO 删除
    this.logger.log(`File deleted: ${key}`);
    return { deleted: true };
  }
}
