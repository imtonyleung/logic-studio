import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  Get,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConflictService } from './conflict.service';

@UseGuards(JwtAuthGuard)
@Controller('conflicts')
export class ConflictController {
  constructor(private readonly conflictService: ConflictService) {}

  /** POST /api/conflicts/detect — 检测冲突 */
  @Post('detect')
  async detectConflict(
    @Request() req,
    @Body() body: { document_id: string; locked_at: string },
  ) {
    const lockedAt = new Date(body.locked_at);
    const hasConflict = await this.conflictService.detectConflict(
      body.document_id,
      lockedAt,
      req.user.userId,
    );
    return { hasConflict };
  }

  /** POST /api/conflicts/:id/merge — 合并冲突 */
  @Post(':id/merge')
  async mergeConflict(
    @Request() req,
    @Param('id') _documentId: string,
    @Body() body: { server_content: any; client_content: any; strategy?: string },
  ) {
    const result = await this.conflictService.mergeContents(
      body.server_content,
      body.client_content,
      { mergeStrategy: body.strategy as any },
    );
    return result;
  }

  /** POST /api/conflicts/:id/resolve-manual — 请求手动解决 */
  @Post(':id/resolve-manual')
  async requestManualResolve(
    @Request() req,
    @Param('id') _documentId: string,
    @Body() body: { conflict_id: string },
  ) {
    return this.conflictService.requestManualResolve(_documentId, body.conflict_id);
  }
}
