import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AIService } from './ai.service';
import type { AiChatRequest, AiResult } from './ai.service';
import type { AiConversation } from './ai.service';

@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AIService) {}

  // ── Token Setup ──

  @Get('token')
  async getTokenStatus(@Request() req) {
    const providers = await this.aiService.listProviders(req.user.userId);
    const tokens = await Promise.all(
      providers.map(p => this.aiService.getTokenInfo(req.user.userId, p as any)),
    );
    return {
      configured: providers.length > 0,
      providers: tokens.filter((t): t is NonNullable<typeof t> => t !== null).map(t => ({
        provider: t.provider,
        model: t.model,
        baseUrl: t.baseUrl,
        updatedAt: t.updatedAt?.toISOString(),
        usageCount: t.usageCount,
      })),
    };
  }

  @Post('token')
  @HttpCode(HttpStatus.OK)
  async saveToken(@Request() req, @Body() body: { apiKey: string; provider?: string; baseUrl?: string; model?: string }) {
    if (!body.apiKey || body.apiKey.length < 8) {
      throw new BadRequestException('API Key 长度至少 8 个字符');
    }
    const provider = (body.provider || 'openai') as any;
    const saved = await this.aiService.setupToken(req.user.userId, provider, body.apiKey, {
      baseUrl: body.baseUrl,
      model: body.model,
    });
    return { saved: true, provider: saved.provider, model: saved.model };
  }

  @Delete('token/:provider')
  @HttpCode(HttpStatus.OK)
  async deleteToken(@Request() req, @Param('provider') provider: string) {
    await this.aiService.deleteToken(req.user.userId, provider as any);
    return { deleted: true };
  }

  // ── Route A: File Upload → Diagram ──

  @Post('import/upload')
  @UseInterceptors(FileInterceptor('file'))
  async importFile(@Request() req, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('未上传文件');
    const result = await this.aiService.routeA(req.user.userId, file.buffer, file.originalname, file.mimetype);
    if (result.error) throw new BadRequestException(result.error);
    return result;
  }

  // ── Route B: Sketch → AI-Assisted Refinement ──

  @Post('route-b')
  async routeB(@Request() req, @Body() body: { graphData: any; instruction: string }) {
    if (!body.graphData || !body.instruction) {
      throw new BadRequestException('graphData and instruction are required');
    }
    const result = await this.aiService.routeB(req.user.userId, body.graphData, body.instruction);
    if (!result.success && result.error) throw new BadRequestException(result.error);
    return result;
  }

  // ── Audit ──

  @Post('audit')
  async audit(@Request() req, @Body() body: { graphData: any }) {
    if (!body.graphData) throw new BadRequestException('graphData is required');
    const result = await this.aiService.auditGraph(req.user.userId, body.graphData);
    if (!result.success && result.error) throw new BadRequestException(result.error);
    return result;
  }

  // ── Refine: 携带质检 issues 清单，让 AI 有界重生成 ──

  @Post('refine')
  async refine(@Request() req, @Body() body: { graphData: any; issues: Array<{ code: string; severity: string; message: string }>; previousAttempts?: number }) {
    if (!body.graphData || !body.issues) {
      throw new BadRequestException('graphData and issues are required');
    }
    const result = await this.aiService.refine(req.user.userId, body.graphData, body.issues, body.previousAttempts ?? 0);
    if (!result.success && result.error) throw new BadRequestException(result.error);
    return result;
  }

  // ── Chat ──

  @Post('chat')
  async chat(@Request() req, @Body() body: AiChatRequest) {
    if (!body.message) throw new BadRequestException('message is required');
    const result: AiResult = await this.aiService.chat(req.user.userId, body);
    if (!result.success && result.error) throw new BadRequestException(result.error);
    return result;
  }

  @Get('conversations')
  async getConversations(@Request() req): Promise<AiConversation[]> {
    return this.aiService.getConversations(req.user.userId);
  }

  @Get('conversations/:id')
  async getConversation(@Request() req, @Param('id') id: string): Promise<AiConversation | null> {
    return this.aiService.getConversation(req.user.userId, id);
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.OK)
  async deleteConversation(@Request() req, @Param('id') id: string) {
    const deleted = await this.aiService.deleteConversation(req.user.userId, id);
    if (!deleted) throw new BadRequestException('Conversation not found');
    return { deleted: true };
  }
}
