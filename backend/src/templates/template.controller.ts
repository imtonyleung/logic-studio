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
import { TemplateService } from './template.service';
import { DocumentService } from '../documents/document.service';

@UseGuards(JwtAuthGuard)
@Controller('templates')
export class TemplateController {
  constructor(
    private readonly templateService: TemplateService,
    private readonly documentService: DocumentService,
  ) {}

  /** GET /api/templates — 获取所有公开模板 */
  @Get()
  async findAll() {
    return this.templateService.findAll();
  }

  /** GET /api/templates/my — 获取我的模板 */
  @Get('my')
  async findMy(@Request() req) {
    return this.templateService.findUserTemplates(req.user.userId);
  }

  /** GET /api/templates/:id — 获取单个模板 */
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.templateService.findById(id);
  }

  /** POST /api/templates — 创建模板 */
  @Post()
  async create(@Request() req, @Body() body: {
    name: string;
    description?: string;
    type: string;
    graphData: any;
    thumbnail?: string;
    tags?: string[];
  }) {
    return this.templateService.create({
      owner_id: req.user.userId,
      ...body,
    });
  }

  /** PATCH /api/templates/:id — 更新模板 */
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: Partial<{ name: string; description: string; type: string; graphData: any; thumbnail: string; tags: string[] }>) {
    return this.templateService.update(id, body);
  }

  /** DELETE /api/templates/:id — 删除模板 */
  @Delete(':id')
  async remove(@Param('id') id: string, @Request() req) {
    const template = await this.templateService.findById(id);
    if (!template) throw new Error('NOT_FOUND');
    if (template.owner_id !== req.user.userId) throw new Error('FORBIDDEN');
    return this.templateService.remove(id);
  }

  /** POST /api/templates/:id/clone — 复制模板为文档 */
  @Post(':id/clone')
  async clone(@Param('id') id: string, @Request() req) {
    return this.templateService.cloneAsDocument(id, req.user.userId);
  }
}
