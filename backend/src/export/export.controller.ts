import {
  Controller,
  Get,
  Param,
  UseGuards,
  Response,
  Header,
} from '@nestjs/common';
import { ExportService } from './export.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { Response as ExpressResponse } from 'express';

@UseGuards(JwtAuthGuard)
@Controller('export')
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  /** GET /api/export/:id/lsd — 导出 LSD 文件 */
  @Get(':id/lsd')
  @Header('Content-Type', 'application/json')
  @Header('Content-Disposition', 'attachment; filename="document.lsd"')
  async exportLSD(
    @Param('id') documentId: string,
    @Response() res: ExpressResponse,
  ) {
    const result = await this.exportService.exportAsLSD(documentId);
    res.json(result.content);
  }
}
