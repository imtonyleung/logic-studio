import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DocumentService, DocumentType } from './document.service';

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentController {
  constructor(private readonly documentService: DocumentService) {}

  @Get()
  findAll(
    @Request() req,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('search') search?: string,
    @Query('type') type?: string,
  ) {
    return this.documentService.findAll(
      req.user.userId,
      parseInt(page, 10),
      parseInt(limit, 10),
      search,
      type,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.documentService.findById(id);
  }

  @Post()
  create(
    @Request() req,
    @Body()
    body: {
      title: string;
      description?: string;
      type?: DocumentType;
      graphData?: any;
    },
  ) {
    return this.documentService.create({ ...body, owner_id: req.user.userId });
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: any) {
    return this.documentService.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.documentService.remove(id);
  }

  /** GET /api/documents/:id/versions — 获取版本历史 */
  @Get(':id/versions')
  async getVersions(
    @Param('id') id: string,
    @Request() req,
    @Query('limit') limit = '20',
  ) {
    return this.documentService.getVersions(id, parseInt(limit, 10));
  }

  /** POST /api/documents/:id/rollback — 回滚到指定版本 */
  @Post(':id/rollback')
  async rollback(
    @Param('id') id: string,
    @Request() req,
    @Body() body: { version: number },
  ) {
    return this.documentService.rollbackToVersion(id, body.version);
  }
}
