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
    const list = await this.aiService.listAllTokens(req.user.userId);
    return {
      // configured = 存在「使用中」的配置（金鳞池 llmEnabled 语义）
      configured: list.some(t => t.isActive),
      providers: list.map(t => ({
        provider: t.provider,
        model: t.model,
        baseUrl: t.baseUrl,
        isActive: t.isActive,
        updatedAt: t.updatedAt?.toISOString(),
        usageCount: t.usageCount,
      })),
    };
  }

  @Post('token')
  @HttpCode(HttpStatus.OK)
  async saveToken(@Request() req, @Body() body: { apiKey?: string; name?: string; provider?: string; baseUrl?: string; model?: string }) {
    if (!body.baseUrl || !body.baseUrl.trim()) {
      throw new BadRequestException('请填写 Base URL');
    }
    if (!body.model || !body.model.trim()) {
      throw new BadRequestException('请填写模型名');
    }
    // 连接命名 = 自由文本（同 name upsert：同名覆盖该配置；Key 留空 = 编辑保留旧 Key）。留空默认「我的模型」
    const name = String(body.name ?? body.provider ?? '').trim().slice(0, 100) || '我的模型';
    const saved = await this.aiService.setupToken(req.user.userId, name, body.apiKey || '', {
      baseUrl: body.baseUrl.trim(),
      model: body.model.trim(),
    });
    return { saved: true, provider: saved.provider, model: saved.model };
  }

  /** POST /api/v1/ai/token/test — 测试 API Key 连通性（不落库），供 LLM 引导向导『测试』按钮调用 */
  @Post('token/test')
  @HttpCode(HttpStatus.OK)
  async testToken(@Request() req, @Body() body: { apiKey: string; baseUrl?: string; model?: string }) {
    if (!body.apiKey || body.apiKey.length < 8) {
      throw new BadRequestException('API Key 长度至少 8 个字符');
    }
    if (!body.baseUrl || !body.baseUrl.trim() || !body.model || !body.model.trim()) {
      throw new BadRequestException('请填写 Base URL 与模型名');
    }
    // 命名与连通性无关：一律走 OpenAI 兼容端点验证（OpenAiProvider + 用户 baseUrl/model）
    return this.aiService.testConnection('openai', body.apiKey, {
      baseUrl: body.baseUrl.trim(),
      model: body.model.trim(),
    });
  }

  /** POST /api/v1/ai/token/models — 拉取 OpenAI 兼容 /models 列表（供表单「拉取模型」按钮，不落库） */
  @Post('token/models')
  @HttpCode(HttpStatus.OK)
  async fetchModels(@Request() req, @Body() body: { baseUrl?: string; apiKey?: string }) {
    return { models: await this.aiService.fetchModels(body.baseUrl || '', body.apiKey || '') };
  }

  /** POST /api/v1/ai/token/:provider/activate — 把指定连接设为「使用中」（provider 参数已由 Express 解码） */
  @Post('token/:provider/activate')
  @HttpCode(HttpStatus.OK)
  async activateToken(@Request() req, @Param('provider') provider: string) {
    const ok = await this.aiService.activateToken(req.user.userId, provider);
    if (!ok) throw new BadRequestException('连接不存在');
    return { activated: true, provider };
  }

  @Delete('token/:provider')
  @HttpCode(HttpStatus.OK)
  async deleteToken(@Request() req, @Param('provider') provider: string) {
    const ok = await this.aiService.deleteToken(req.user.userId, provider);
    if (!ok) throw new BadRequestException('连接不存在');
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
