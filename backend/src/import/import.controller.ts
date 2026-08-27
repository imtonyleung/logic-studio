import { Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ImportService } from './import.service';

@UseGuards(JwtAuthGuard)
@Controller('import')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(@UploadedFile() file: any) {
    if (!file) {
      return { success: false, error: '未上传文件' };
    }

    // 从 JWT payload 获取 userId（这里简化处理，实际应从 request.user 获取）
    const userId = 'current-user';

    const result = await this.importService.importFile(
      userId,
      file.buffer,
      file.originalname,
      file.mimetype,
    );

    return result;
  }
}
