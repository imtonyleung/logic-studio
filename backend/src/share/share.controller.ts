import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ShareService } from './share.service';

@UseGuards(JwtAuthGuard)
@Controller('shares')
export class ShareController {
  constructor(private readonly shareService: ShareService) {}

  /** POST /api/shares — 创建分享链接 */
  @Post()
  async createShare(
    @Request() req,
    @Body() body: {
      document_id: string;
      access_level?: 'view' | 'edit';
      expires_in_days?: number;
      password?: string;
    },
  ) {
    const link = await this.shareService.createShareLink(
      body.document_id,
      req.user.userId,
      body.access_level,
      body.expires_in_days,
      body.password,
    );
    // 动态构建分享 URL（基于请求 host）
    const baseUrl = req.headers.host
      ? `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`
      : `https://${process.env.APP_DOMAIN || 'localhost'}`;
    return {
      share_key: link.share_key,
      share_url: `${baseUrl}/view/${link.share_key}`,
      access_level: link.access_level,
      expires_at: link.expires_at,
    };
  }

  /** GET /api/shares — 获取我的分享链接 */
  @Get()
  async getUserShares(@Request() req) {
    return this.shareService.getUserShareLinks(req.user.userId);
  }

  /** DELETE /api/shares/:shareKey — 禁用分享 */
  @Delete(':shareKey')
  async disableShare(@Param('shareKey') shareKey: string, @Request() req) {
    const result = await this.shareService.disableShareLink(shareKey, req.user.userId);
    return { success: result };
  }

  /** GET /api/shares/view/:shareKey — 访问分享页面（公开） */
  @Get('view/:shareKey')
  async viewShare(@Param('shareKey') shareKey: string) {
    const link = await this.shareService.getShareLink(shareKey);
    if (!link) {
      return { error: '分享链接不存在或已过期' };
    }
    await this.shareService.incrementViewCount(shareKey);
    return {
      share_key: link.share_key,
      document_id: link.document_id,
      document_name: link.document_name,
      access_level: link.access_level,
      owner_name: link.owner_name,
      view_count: link.view_count,
    };
  }
}
