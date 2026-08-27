import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DocumentSearchService } from './document-search.service';

@UseGuards(JwtAuthGuard)
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: DocumentSearchService) {}

  /** GET /api/search/documents — 文档列表搜索 */
  @Get('documents')
  async searchDocuments(
    @Request() req,
    @Query('q') query?: string,
    @Query('type') type?: string,
    @Query('tags') tags?: string,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
  ) {
    const tagsArray = tags ? tags.split(',') : undefined;
    const result = await this.searchService.searchDocuments(
      req.user.userId,
      query,
      type,
      tagsArray,
      parseInt(page, 10),
      parseInt(pageSize, 10),
    );
    return result;
  }

  /** POST /api/search/documents/:id/content — 文档内内容搜索 */
  @Post('documents/:id/content')
  async searchContent(
    @Param('id') documentId: string,
    @Request() req,
    @Body() body: { query: string },
  ) {
    return this.searchService.searchContent(
      documentId,
      body.query,
      req.user.userId,
    );
  }
}
