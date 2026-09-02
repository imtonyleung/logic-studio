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
  NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../permission/roles.guard';
import { Roles } from '../permission/roles.decorator';
import { DocumentService, DocumentType } from './document.service';

@Controller('documents')
@UseGuards(JwtAuthGuard, RolesGuard)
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
  @Roles('admin', 'editor')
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
  @Roles('admin', 'editor')
  update(@Param('id') id: string, @Body() body: any, @Request() req) {
    return this.documentService.update(id, body, {
      userId: req.user.userId,
      username: req.user.username,
    });
  }

  @Delete(':id')
  @Roles('admin')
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

  /** GET /api/documents/:id/versions/:version — 单个版本完整内容（Delta 对比） */
  @Get(':id/versions/:version')
  async getVersionDetail(@Param('id') id: string, @Param('version') version: string) {
    const detail = await this.documentService.getVersionDetail(id, parseInt(version, 10));
    if (!detail) throw new NotFoundException('Version not found');
    return detail;
  }

  /** PATCH /api/documents/:id/versions/:version/meta — 版本命名与标签（6.2.4） */
  @Patch(':id/versions/:version/meta')
  @Roles('admin', 'editor')
  async setVersionMeta(
    @Param('id') id: string,
    @Param('version') version: string,
    @Body() body: { label?: string | null; tags?: string[] },
    @Request() req,
  ) {
    return this.documentService.setVersionMeta(id, parseInt(version, 10), body, {
      userId: req.user.userId,
      username: req.user.username,
    });
  }

  /** POST /api/documents/:id/rollback — 回滚到指定版本 */
  @Post(':id/rollback')
  @Roles('admin', 'editor')
  async rollback(
    @Param('id') id: string,
    @Request() req,
    @Body() body: { version: number },
  ) {
    return this.documentService.rollbackToVersion(id, body.version, {
      userId: req.user.userId,
      username: req.user.username,
    });
  }

  /** GET /api/documents/:id/audit — 操作审计日志（6.2.5） */
  @Get(':id/audit')
  async getAuditLogs(@Param('id') id: string, @Query('limit') limit = '100') {
    return this.documentService.getAuditLogs(id, parseInt(limit, 10));
  }
}
