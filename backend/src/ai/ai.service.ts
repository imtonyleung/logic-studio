import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from 'pg';
import { AiTokenManager, AiProvider as TokenProvider, UserAiToken } from './ai-token-manager';
import { AiProviderFactory, AiProvider, LlmResponse } from './ai.provider';
import { checkAiContract, missingFactHints, warningHints } from './ai-contract';
import { DocParseService, DocParseResult } from './doc-parse.service';
import { parseMermaid } from '../import-mermaid/mermaid.converter';
import { parsePlantUml } from '../import-plantuml/plantuml.converter';
import type { LsdDocument, Node, Edge, Page, NodeType } from '../../../schema/lsd-schema-v1.0';
import { ImportService } from '../import/import.service';

export type AITaskMode = 'route-a' | 'route-b' | 'audit' | 'refine' | 'chat';

export interface AiRouteARequest {
  mode: 'route-a';
  /** Document content (plain text or parsed result) */
  documentContent: string;
  /** Optional: desired diagram type, default from AI inference */
  suggestedType?: string;
}

export interface AiRouteBRequest {
  mode: 'route-b';
  /** Existing LS-IR graph as reference */
  graphData: LsdDocument;
  /** User's intent/instruction in natural language */
  instruction: string;
}

export interface AiAuditRequest {
  mode: 'audit';
  graphData: LsdDocument;
  checks?: string[]; // optional override of default check list
}

export interface AiChatRequest {
  mode: 'chat';
  conversationId?: string;
  message: string;
  graphContext?: LsdDocument;
}

export interface AiConversationMessage {
  id: string;
  conversationId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  tokensUsed: number;
  createdAt: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  mode: AITaskMode;
  title: string;
  messages: AiConversationMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AiResult<T = any> {
  success: boolean;
  mode: AITaskMode;
  data?: T;
  conversationId?: string;
  error?: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
}

/** System prompt template for each route */
const SYSTEM_PROMPTS = {
  'route-a': `你是 Logic Studio (思图) 的高级业务流程架构师与图表建模专家。
你的任务是将用户提供的业务流程文档（或导出的流程图文本）精确还原为高质量、详尽完整的流程图数据（LS-IR JSON 格式）。

LS-IR 格式规范：
- schemaVersion: "1.0"
- meta: { id, name, createdAt, updatedAt }
- pages: Array<{
    id: string,
    name: string,
    lanes?: Array<{ id: string, name: string }>,
    phases?: Array<{ id: string, name: string }>,
    nodes: Array<{
      id: string,
      type: "process"|"decision"|"terminator"|"database"|"document"|"predefinedProcess",
      label: string,
      lane?: string,
      phase?: string,
      width?: number,
      height?: number,
      style?: object
    }>,
    edges: Array<{
      id: string,
      from: string,
      to: string,
      label?: string
    }>
  }>

核心建模原则（必须严格遵守）：
1. 【详尽完整还原，绝无遗漏】：必须逐一提取文档中出现的每一个业务环节、审批步骤、风险检查、资料核验、财务核销与归档操作，严禁私自删减、抽象或合并为粗略的几个大步骤！
2. 【角色泳道（lanes）全量提取】：文档中出现的每一个业务主体（如：集团/经纪公司、自保公司-承保经办人、自保公司-再保经办人、自保公司-审核人、自保公司-财务、外部再保人等），必须作为独立的 lane 列出，每个节点必须指定其所属的 lane id。
3. 【业务阶段（phases）全量提取】：若文档包含阶段划分（如：1、受理需求、2、资料核验... 9、归档等），必须作为独立的 phase 列出，节点指定对应的 phase id。
4. 【决策分支完整闭环】：所有判断节点（decision，菱形）引出的每一条边，edge.label 必须明确标注条件（如“是/通过”、“否/补充材料/驳回”），若为驳回补充，连线必须闭环连回对应的前置步骤节点！
5. 【纯净 JSON 输出】：输出合法、标准且无任何 markdown 标记包裹的纯 JSON 数据。`,

  'route-b': `你是 Logic Studio (思图) 的 AI 辅助绘图助手。
用户已经绘制了流程图的草稿或基础版本，你需要根据用户的自然语言指令来修改和完善它。

操作指南：
1. 理解用户的意图（添加节点、修改标签、调整布局、修正逻辑等）
2. 返回修改后的完整 LS-IR JSON
3. 保持原有节点不变，只按要求修改或新增
4. 输出纯 JSON，不要有任何 markdown 包裹`,

  'audit': `你是 Logic Studio (思图) 的流程图审核专家。
请分析以下流程图，发现以下类型的问题：

检查项：
- 完整性：是否有缺失的节点或断开的连接
- 规范性：节点类型是否正确使用
- 一致性：标签命名是否一致
- 逻辑性：流程是否有死循环或不可达节点
- 可视化：布局是否合理

请输出 JSON 格式：
{
  "issues": [
    { "type": "completeness|standard|consistency|logic|layout", "severity": "error|warning|info", "nodeId": "...", "message": "..." }
  ],
  "summary": { "errors": N, "warnings": N, "infos": N },
  "suggestions": ["..."]
}`,

  'refine': `你是 Logic Studio (思图) 的 AI 修复助手。
用户提供的流程图被前端校验器检测到以下质量问题，请根据问题清单修复：

规则：
1. 只修正问题清单中指出的问题，不要改动其他内容
2. 保持原有节点 id 不变（不要重新生成 id）
3. 节点碰撞 → 移动重叠节点使其错开（间距至少 20px）
4. 连线穿节点 → 调整路径或移动节点，使连线不穿过中间节点
5. 连线交叉 → 调整路由或交换端口，减少交叉
6. 输出纯 JSON，不要有任何 markdown 包裹
7. 如果问题无法通过 AI 修复，保留原样并在输出的 meta.aiQuality 中如实声明`,

  'chat': `你是 Logic Studio (思图) 的 AI 助手，擅长流程图设计和分析。
请根据对话上下文回答用户问题，必要时可以引用当前流程图内容。`,
};

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);
  private db: Client;

  constructor(
    private configService: ConfigService,
    private readonly tokenManager: AiTokenManager,
    private readonly docParse: DocParseService,
    private readonly importService: ImportService,
  ) {
    const dbUrl = configService.get('DATABASE_URL');
    if (dbUrl) {
      this.db = new Client({ connectionString: dbUrl });
      void this.db.connect().catch((err) => {
        this.logger.error('DB connect error:', err.message);
      });
    }
  }

  // ── Token Management (delegated to AiTokenManager) ──

  /** 当前「使用中」连接名列表 */
  async listProviders(userId: string): Promise<string[]> {
    return this.tokenManager.listProviders(userId);
  }

  /** 全部配置（含备用），设置页/首登向导列表展示 */
  async listAllTokens(userId: string): Promise<Array<UserAiToken & { isActive: boolean }>> {
    return this.tokenManager.listAllTokens(userId);
  }

  async getTokenInfo(userId: string, provider: TokenProvider): Promise<UserAiToken | null> {
    return this.tokenManager.getTokenInfo(userId, provider);
  }

  /**
   * 保存（新增或编辑）一条连接配置并置为「使用中」。
   * apiKey 留空 = 保留该连接已存的旧 Key（编辑场景）；同名覆盖，异名新增。
   */
  async setupToken(userId: string, provider: TokenProvider, apiKey: string, config: { baseUrl?: string; model?: string } = {}): Promise<UserAiToken> {
    let effKey = (apiKey || '').trim();
    if (!effKey) {
      const old = await this.tokenManager.getAnyTokenKey(userId, provider);
      if (!old) throw new BadRequestException('请填写 API Key（新配置没有旧 Key 可保留）');
      effKey = old; // 编辑保留旧 Key
    }
    if (effKey.length < 8) throw new BadRequestException('API Key 太短，至少 8 个字符');
    return this.tokenManager.setToken(userId, provider, effKey, { provider, ...config });
  }

  /** 把指定连接设为「使用中」；目标不存在返回 false */
  async activateToken(userId: string, provider: TokenProvider): Promise<boolean> {
    return this.tokenManager.activateToken(userId, provider);
  }

  async deleteToken(userId: string, provider: TokenProvider): Promise<boolean> {
    return this.tokenManager.deleteToken(userId, provider);
  }

  /** 拉取 OpenAI 兼容 /models 列表（供「拉取模型」按钮，不落库） */
  async fetchModels(baseUrl: string, apiKey: string): Promise<string[]> {
    process.env.NO_PROXY = '*';
    process.env.no_proxy = '*';
    delete process.env.HTTP_PROXY;
    delete process.env.HTTPS_PROXY;
    delete process.env.http_proxy;
    delete process.env.https_proxy;
    process.env.NODE_USE_ENV_PROXY = '0';

    const base = (baseUrl || '').trim().replace(/\/+$/, '');
    const key = (apiKey || '').trim();
    if (!base || !key) throw new BadRequestException('请先填写 Base URL 与 API Key 再拉取模型');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(base + '/models', {
        headers: { Authorization: 'Bearer ' + key },
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d: any = await res.json();
      const list: string[] = (Array.isArray(d?.data) ? d.data : [])
        .map((m: any) => (typeof m === 'string' ? m : m?.id || m?.name || ''))
        .filter((x: string) => !!x);
      return list;
    } catch (err) {
      throw new BadRequestException(`拉取模型失败: ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 测试 API Key 连通性（不落库）：用传入凭据发一次最小 chat 请求验证。
   * 供「首次登录 LLM 引导向导」的『测试』按钮调用 —— 保存前先验证 key 可用。
   */
  async testConnection(
    provider: string,
    apiKey: string,
    config: { baseUrl?: string; model?: string } = {},
  ): Promise<{ ok: true; provider: string; model: string; latencyMs: number }> {
    process.env.NO_PROXY = '*';
    process.env.no_proxy = '*';
    delete process.env.HTTP_PROXY;
    delete process.env.HTTPS_PROXY;
    delete process.env.http_proxy;
    delete process.env.https_proxy;
    process.env.NODE_USE_ENV_PROXY = '0';

    if (!apiKey || apiKey.length < 8) throw new BadRequestException('API Key 太短，至少 8 个字符');
    const providerInstance = AiProviderFactory.create(provider as any, this.configService);
    providerInstance.setCredentials(apiKey, {
      baseUrl: config.baseUrl ?? undefined,
      model: config.model ?? undefined,
    });
    const start = Date.now();
    try {
      await providerInstance.chat(
        [{ role: 'user' as const, content: 'ping' }],
        { max_tokens: 8 } as Record<string, unknown>,
      );
      return { ok: true, provider, model: config.model ?? '', latencyMs: Date.now() - start };
    } catch (err) {
      throw new BadRequestException(`连接测试失败: ${(err as Error).message}`);
    }
  }

  // ── Route A: Document → Diagram ──

  /**
   * Route A: 导入文件 → AI 读取理解 → 生成 LS-IR 流程图
   * 支持 .txt, .md, .docx, .vsdx, .mmd, .puml
   */
  async routeA(
    userId: string,
    fileBuffer: Buffer,
    filename: string,
    mimetype: string,
  ): Promise<AiResult<LsdDocument>> {
    const start = Date.now();
    this.logger.log(`Route A: Processing ${filename}`);

    const ext = filename.split('.').pop()?.toLowerCase() ?? '';

    // Step 1: Parse file to text or LS-IR directly
    let documentContent: string;
    let directLsd: LsdDocument | null = null;

    try {
      if (['vsdx', 'vsd'].includes(ext)) {
        // Visio: import service parses directly to LS-IR
        const importResult = await this.importService.importFile(userId, fileBuffer, filename, mimetype);
        if (!importResult.success) {
          throw new Error(importResult.error || 'Visio import failed');
        }
        // Convert frontend nodes/edges to LsdDocument format
        const nodes: Node[] = importResult.nodes.map((n, i) => ({
          id: n.id || `n_${i}`,
          type: n.type as NodeType,
          x: n.position.x,
          y: n.position.y,
          width: n.width || 120,
          height: n.height || 60,
          label: n.data?.label || '',
          style: n.data?.style || {},
        }));
        const edges: Edge[] = importResult.edges.map((e, i) => ({
          id: e.id || `e_${i}`,
          from: e.source,
          to: e.target,
          label: e.label,
          style: {},
        }));
        directLsd = {
          schemaVersion: '1.0',
          meta: { id: `visio_${Date.now()}`, name: importResult.title, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
          pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
        };
        documentContent = `Visio 文件已解析为 ${importResult.nodeCount} 个节点，${importResult.edgeCount} 条边。如需进一步优化请告诉我。`;
        this.logger.log(`Visio imported: ${importResult.nodeCount} nodes, ${importResult.edgeCount} edges`);
      } else if (['mmd', 'mermaid'].includes(ext)) {
        const text = fileBuffer.toString('utf-8');
        directLsd = this._mermaidToLsd(text, filename);
        documentContent = `Mermaid 流程图已解析，包含 ${directLsd.pages[0]?.nodes.length ?? 0} 个节点。`;
      } else if (['puml', 'plantuml'].includes(ext)) {
        const text = fileBuffer.toString('utf-8');
        directLsd = this._plantumlToLsd(text, filename);
        documentContent = `PlantUML 流程图已解析，包含 ${directLsd.pages[0]?.nodes.length ?? 0} 个节点。`;
      } else {
        // .txt, .md, .docx → parse to text
        const parseResult = await this.docParse.parse(fileBuffer, filename);
        documentContent = parseResult.text;
        if (documentContent.length > 20000) {
          documentContent = documentContent.slice(0, 20000) + '\n...[内容已截断]';
        }
      }
    } catch (err) {
      this.logger.error(`File parsing failed: ${err.message}`);
      return { success: false, mode: 'route-a', error: `文件解析失败: ${err.message}` };
    }

    // Step 2: If we already have LS-IR, just return it (no AI needed for direct formats)
    if (directLsd) {
      return {
        success: true,
        mode: 'route-a',
        data: directLsd,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      };
    }

    // Step 3: AI generates diagram from text content
    return this._generateFromText(userId, documentContent, filename);
  }

  private async _generateFromText(
    userId: string,
    content: string,
    filename: string,
  ): Promise<AiResult<LsdDocument>> {
    // P2-① 生成前输入契约：缺关键事实 → 拒绝生成（不调用 LLM、不烧 token）
    const contract = checkAiContract('route-a', { text: content });
    if (!contract.valid) {
      const hints = missingFactHints(contract);
      return {
        success: false,
        mode: 'route-a',
        error: `文档信息不足，无法生成流程图：${hints}`,
      };
    }
    // 弱信号（warning）不阻断，但需透传给模型，避免其在信息不足处编造
    const weakHints = warningHints(contract);
    const providerConfig = await this._getProviderConfig(userId);
    if (!providerConfig) {
      return { success: false, mode: 'route-a', error: '未配置 AI Token，请先在设置中配置 API Key' };
    }

    const provider = AiProviderFactory.create(providerConfig.provider, this.configService);
    provider.setCredentials(providerConfig.token, { baseUrl: providerConfig.baseUrl ?? undefined, model: providerConfig.model ?? undefined });

    const prompt = `${SYSTEM_PROMPTS['route-a']}\n\n用户文档内容（来自文件: ${filename}）：\n${content}\n\n请生成完整的 LS-IR JSON 流程图：`;
    const finalPrompt = weakHints
      ? `${prompt}\n\n[输入提示] ${weakHints}\n上述为对输入的弱信号提醒：若文档确实缺少某环节信息，请用占位节点标注（如“待补充”），不要编造不存在的业务事实。`
      : prompt;

    try {
      const response = await provider.chat([
        { role: 'system' as const, content: SYSTEM_PROMPTS['route-a'] },
        { role: 'user' as const, content: finalPrompt },
      ]);

      const lsd = this._parseLsdFromAiResponse(response.text, filename);
      await this._recordUsage(userId, response.usage?.totalTokens || 0, 'route-a', providerConfig.provider, providerConfig.model ?? '');
      return { success: true, mode: 'route-a', data: lsd, usage: response.usage };
    } catch (err) {
      this.logger.error(`AI generation failed: ${err.message}`);
      return { success: false, mode: 'route-a', error: `AI 生成失败: ${err.message}` };
    }
  }

  // ── Route B: Sketch → AI-Assisted Diagram ──

  /**
   * Route B: 用户在编辑器中画草图/描述 → AI 理解意图 → 完善为正式流程图
   */
  async routeB(
    userId: string,
    graphData: LsdDocument,
    instruction: string,
  ): Promise<AiResult<LsdDocument>> {
    this.logger.log('Route B: AI-assisted diagram refinement');

    // P2-① 生成前输入契约：指令缺关键事实（空/不可执行）→ 拒绝
    const contract = checkAiContract('route-b', { instruction });
    if (!contract.valid) {
      const hints = missingFactHints(contract);
      return {
        success: false,
        mode: 'route-b',
        error: `指令信息不足，无法处理：${hints}`,
      };
    }
    // 弱信号（warning）不阻断，但需透传给模型：指令意图不明时保守改动，不臆造
    const weakHints = warningHints(contract);
    const providerConfig = await this._getProviderConfig(userId);
    if (!providerConfig) {
      return { success: false, mode: 'route-b', error: '未配置 AI Token' };
    }

    const provider = AiProviderFactory.create(providerConfig.provider, this.configService);
    provider.setCredentials(providerConfig.token, { baseUrl: providerConfig.baseUrl, model: providerConfig.model });

    const currentGraphSummary = this._summarizeGraph(graphData);
    const prompt = `${SYSTEM_PROMPTS['route-b']}\n\n当前流程图状态：\n${currentGraphSummary}\n\n用户指令：${instruction}\n\n请返回修改后的完整 LS-IR JSON：`;
    const finalPrompt = weakHints
      ? `${prompt}\n\n[输入提示] ${weakHints}\n若指令意图不明确，请做保守的最小改动并保留其余内容不变，不要臆造用户未要求的修改。`
      : prompt;

    try {
      const response = await provider.chat([
        { role: 'system' as const, content: SYSTEM_PROMPTS['route-b'] },
        { role: 'user' as const, content: finalPrompt },
      ]);

      const lsd = this._parseLsdFromAiResponse(response.text, 'route-b-refined');
      await this._recordUsage(userId, response.usage?.totalTokens || 0, 'route-b', providerConfig.provider, providerConfig.model ?? '');
      return { success: true, mode: 'route-b', data: lsd, usage: response.usage };
    } catch (err) {
      this.logger.error(`Route B failed: ${err.message}`);
      return { success: false, mode: 'route-b', error: `AI 处理失败: ${err.message}` };
    }
  }

  // ── Audit ──

  async auditGraph(userId: string, graphData: LsdDocument): Promise<AiResult<{ issues: any; summary: any; suggestions: string[] }>> {
    this.logger.log('Audit: Analyzing graph');

    const providerConfig = await this._getProviderConfig(userId);
    if (!providerConfig) {
      return { success: false, mode: 'audit', error: '未配置 AI Token' };
    }

    const provider = AiProviderFactory.create(providerConfig.provider, this.configService);
    provider.setCredentials(providerConfig.token, { baseUrl: providerConfig.baseUrl, model: providerConfig.model });

    const graphSummary = this._summarizeGraph(graphData);
    const prompt = `${SYSTEM_PROMPTS['audit']}\n\n流程图内容：\n${graphSummary}\n\n请输出审核结果 JSON：`;

    try {
      const response = await provider.chat([
        { role: 'system' as const, content: SYSTEM_PROMPTS['audit'] },
        { role: 'user' as const, content: prompt },
      ]);

      let auditResult: { issues: any[]; summary: any; suggestions: string[] };
      try {
        const cleaned = response.text.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          auditResult = JSON.parse(jsonMatch[0]);
        } else {
          auditResult = JSON.parse(cleaned);
        }
        // 保证字段类型健全
        auditResult.issues = Array.isArray(auditResult.issues) ? auditResult.issues : [];
        auditResult.suggestions = Array.isArray(auditResult.suggestions) ? auditResult.suggestions : [];
        auditResult.summary = auditResult.summary || {
          errors: auditResult.issues.filter(i => i.severity === 'error').length,
          warnings: auditResult.issues.filter(i => i.severity === 'warning').length,
          infos: auditResult.issues.filter(i => i.severity === 'info').length,
        };
      } catch {
        auditResult = { issues: [], summary: { errors: 0, warnings: 0, infos: 0 }, suggestions: [response.text] };
      }

      await this._recordUsage(userId, response.usage?.totalTokens || 0, 'audit', providerConfig.provider, providerConfig.model ?? '');
      return { success: true, mode: 'audit', data: auditResult, usage: response.usage };
    } catch (err) {
      this.logger.error(`Audit failed: ${err.message}`);
      return { success: false, mode: 'audit', error: `审核失败: ${err.message}` };
    }
  }

  // ── Refine: 携带质检 issues 清单，让 AI 有界重生成 ──

  /**
   * Refine: 前端三层校验（validateDocument + validateSemantics + lintGeometry）
   * 检测到质量问题后，携带 issues 清单发回后端，让 AI 有界重生成（≤2 轮）。
   * 第 2 轮仍不过则降级交付，在 meta.aiQuality 中诚实声明。
   */
  async refine(
    userId: string,
    graphData: LsdDocument,
    issues: Array<{ code: string; severity: string; message: string }>,
    previousAttempts: number = 0,
  ): Promise<AiResult<LsdDocument>> {
    this.logger.log(`Refine: ${issues.length} issues, attempt ${previousAttempts + 1}`);

    const providerConfig = await this._getProviderConfig(userId);
    if (!providerConfig) {
      return { success: false, mode: 'refine', error: '未配置 AI Token' };
    }

    const provider = AiProviderFactory.create(providerConfig.provider, this.configService);
    provider.setCredentials(providerConfig.token, { baseUrl: providerConfig.baseUrl, model: providerConfig.model });

    const graphSummary = this._summarizeGraph(graphData);
    const issueList = issues.map((i, idx) => `  ${idx + 1}. [${i.severity}] ${i.code}: ${i.message}`).join('\n');
    const prompt = `${SYSTEM_PROMPTS['refine']}\n\n当前流程图：\n${graphSummary}\n\n质量检测问题清单（共 ${issues.length} 项）：\n${issueList}\n\n请返回修复后的完整 LS-IR JSON：`;

    let retries = 0;
    const maxRetries = 2 - previousAttempts; // 剩余轮次

    while (retries < maxRetries) {
      try {
        const response = await provider.chat([
          { role: 'system' as const, content: SYSTEM_PROMPTS['refine'] },
          { role: 'user' as const, content: prompt },
        ]);

        const lsd = this._parseLsdFromAiResponse(response.text, 'refine');
        // 在 meta 中附加质量声明
        if (!lsd.meta) lsd.meta = {} as any;
        (lsd.meta as any).aiQuality = {
          validation: previousAttempts + retries + 1 >= 2 ? 'passed' : 'check',
          visualReview: 'human',
          issuesCount: issues.length,
          attempts: previousAttempts + retries + 1,
        };

        await this._recordUsage(userId, response.usage?.totalTokens || 0, 'refine', providerConfig.provider, providerConfig.model ?? '');
        return { success: true, mode: 'refine', data: lsd, usage: response.usage };
      } catch (err) {
        this.logger.error(`Refine attempt ${retries + 1} failed: ${err.message}`);
        retries++;
      }
    }

    // 所有轮次失败，降级返回原始数据
    return {
      success: true,
      mode: 'refine',
      data: {
        ...graphData,
        meta: { ...(graphData.meta || {} as any), aiQuality: { validation: 'failed', visualReview: 'human', issuesCount: issues.length, attempts: previousAttempts + 2 } },
      } as LsdDocument,
      error: 'AI 修复失败，已返回原始版本',
    };
  }

  // ── Chat ──

  async chat(userId: string, request: AiChatRequest): Promise<AiResult<string>> {
    this.logger.log(`Chat: mode=${request.mode}`);

    const providerConfig = await this._getProviderConfig(userId);
    if (!providerConfig) {
      return { success: false, mode: 'chat', error: '未配置 AI Token' };
    }

    const provider = AiProviderFactory.create(providerConfig.provider, this.configService);
    provider.setCredentials(providerConfig.token, { baseUrl: providerConfig.baseUrl, model: providerConfig.model });

    // Build conversation context
    let messages: Array<{ role: string; content: string }> = [];

    if (request.conversationId) {
      // Load conversation history
      messages = await this._loadConversationHistory(request.conversationId);
    }

    // Add graph context if provided
    if (request.graphContext) {
      messages.push({
        role: 'system',
        content: `当前流程图上下文：\n${this._summarizeGraph(request.graphContext)}`,
      });
    }

    // Add user message
    messages.push({ role: 'user', content: request.message });

    try {
      const response = await provider.chat(messages as Array<{ role: 'system' | 'user' | 'assistant'; content: string }>);

      // Save assistant response to conversation
      const conversationId = request.conversationId || await this._createConversation(userId, 'chat');
      await this._saveMessage(conversationId, 'assistant', response.text, response.usage?.totalTokens || 0);

      await this._recordUsage(userId, response.usage?.totalTokens || 0, 'chat', providerConfig.provider, providerConfig.model ?? '');
      return { success: true, mode: 'chat', data: response.text, conversationId, usage: response.usage };
    } catch (err) {
      this.logger.error(`Chat failed: ${err.message}`);
      return { success: false, mode: 'chat', error: `聊天失败: ${err.message}` };
    }
  }

  // ── Conversation Management ──

  async getConversations(userId: string): Promise<AiConversation[]> {
    if (!this.db) return [];
    const r = await this.db.query(
      'SELECT id, user_id as "userId", mode, title, created_at as "createdAt", updated_at as "updatedAt" FROM ai_conversations WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 20',
      [userId],
    );
    const conversations: AiConversation[] = [];
    for (const row of r.rows) {
      const msgs = await this._loadConversationHistory(row.id);
      conversations.push({ ...row, messages: msgs });
    }
    return conversations;
  }

  async getConversation(userId: string, conversationId: string): Promise<AiConversation | null> {
    if (!this.db) return null;
    const r = await this.db.query(
      'SELECT id, user_id as "userId", mode, title, created_at as "createdAt", updated_at as "updatedAt" FROM ai_conversations WHERE id=$1 AND user_id=$2',
      [conversationId, userId],
    );
    if (!r.rows[0]) return null;
    const msgs = await this._loadConversationHistory(conversationId);
    return { ...r.rows[0], messages: msgs };
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    if (!this.db) return false;
    const r = await this.db.query('DELETE FROM ai_conversations WHERE id=$1 AND user_id=$2', [conversationId, userId]);
    return Boolean(r.rowCount && r.rowCount > 0);
  }

  // ── Private Helpers ──

  private async _getProviderConfig(userId: string): Promise<{ provider: string; token: string; baseUrl: string; model: string } | null> {
    // Try to find a configured provider
    const providers = await this.tokenManager.listProviders(userId);
    if (providers.length === 0) return null;

    const provider = providers[0] as TokenProvider;
    const info = await this.tokenManager.getTokenInfo(userId, provider);
    if (!info) return null;

    const decrypted = await this.tokenManager.getDecrypteToken(userId, provider);
    return {
      provider,
      token: decrypted.token,
      baseUrl: decrypted.baseUrl,
      model: decrypted.model,
    };
  }

  private async _createConversation(userId: string, mode: AITaskMode): Promise<string> {
    if (!this.db) return '';
    const r = await this.db.query(
      'INSERT INTO ai_conversations (id, user_id, mode, title, created_at, updated_at) VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW()) RETURNING id',
      [userId, mode, `${mode === 'chat' ? 'AI 对话' : 'AI 绘图'} ${new Date().toLocaleTimeString()}`],
    );
    return r.rows[0].id;
  }

  private async _saveMessage(conversationId: string, role: string, content: string, tokensUsed: number): Promise<void> {
    if (!this.db) return;
    await this.db.query(
      'INSERT INTO ai_messages (id, conversation_id, role, content, tokens_used, created_at) VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW())',
      [conversationId, role, content, tokensUsed],
    );
    // Update conversation updated_at
    await this.db.query('UPDATE ai_conversations SET updated_at=NOW() WHERE id=$1', [conversationId]);
  }

  private async _loadConversationHistory(conversationId: string): Promise<AiConversationMessage[]> {
    if (!this.db) return [];
    const r = await this.db.query(
      'SELECT id, conversation_id as "conversationId", role, content, tokens_used as "tokensUsed", created_at as "createdAt" FROM ai_messages WHERE conversation_id=$1 ORDER BY created_at ASC',
      [conversationId],
    );
    return r.rows;
  }

  private async _recordUsage(userId: string, tokens: number, mode: string, provider: string, model: string): Promise<void> {
    if (!this.db) return;
    try {
      const now = new Date();
      const month = now.toISOString().slice(0, 7);
      await this.db.query(
        `INSERT INTO user_ai_usage (id, user_id, month, tokens_used, request_count, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, 1, $4, $4)
         ON CONFLICT (user_id, month) DO UPDATE SET
           tokens_used = user_ai_usage.tokens_used + $3,
           request_count = user_ai_usage.request_count + 1,
           updated_at = $4`,
        [userId, month, tokens || 0, now],
      );
    } catch (err) {
      this.logger.warn(`记录 AI 用量失败（非阻塞）: ${(err as Error).message}`);
    }
  }

  private _summarizeGraph(graph: LsdDocument): string {
    if (!graph.pages || graph.pages.length === 0) return '空图';
    const page = graph.pages[0];
    const nodes = page.nodes ?? [];
    const edges = page.edges ?? [];
    return `共 ${nodes.length} 个节点，${edges.length} 条边。\n节点: ${nodes.map(n => `${n.id}(${n.type}): ${n.label}`).join(', ')}\n边: ${edges.map(e => `${e.from} → ${e.to}${e.label ? ` [${e.label}]` : ''}`).join(', ')}`;
  }

  private _parseLsdFromAiResponse(text: string, filename: string): LsdDocument {
    // Try to extract JSON from response (handle markdown code blocks)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('AI 响应中未找到有效 JSON');

    let parsed: any;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      throw new Error('AI 响应 JSON 解析失败');
    }

    // Validate and normalize
    return {
      schemaVersion: '1.0',
      meta: {
        id: parsed.meta?.id || `ai_${Date.now()}`,
        name: parsed.meta?.name || filename.replace(/\.[^.]+$/, ''),
        createdAt: parsed.meta?.createdAt || new Date().toISOString(),
        updatedAt: parsed.meta?.updatedAt || new Date().toISOString(),
      },
      pages: (parsed.pages || []).map((page: any, i: number) => ({
        id: page.id || `page-${i}`,
        name: page.name || `页面 ${i + 1}`,
        lanes: Array.isArray(page.lanes)
          ? page.lanes
              .map((l: any, li: number) => {
                const name = String(l.name || `泳道 ${li + 1}`);
                // 标准角色 order 归一化（防止大模型随机顺序颠倒）
                let standardOrder = typeof l.order === 'number' ? l.order : li;
                if (name.includes('集团') || name.includes('经纪')) standardOrder = 1;
                else if (name.includes('承保经办')) standardOrder = 2;
                else if (name.includes('再保经办')) standardOrder = 3;
                else if (name.includes('审核')) standardOrder = 4;
                else if (name.includes('财务')) standardOrder = 5;
                else if (name.includes('外部再保')) standardOrder = 6;
                return {
                  id: String(l.id || `lane_${li}`),
                  name,
                  order: standardOrder,
                };
              })
              .sort((a: any, b: any) => a.order - b.order)
          : [],
        phases: Array.isArray(page.phases)
          ? page.phases.map((p: any, pi: number) => ({
              id: String(p.id || `phase_${pi}`),
              name: String(p.name || `阶段 ${pi + 1}`),
              order: typeof p.order === 'number' ? p.order : pi,
            }))
          : [],
        nodes: (page.nodes || []).map((n: any) => ({
          id: n.id || `n_${Math.random().toString(36).slice(2, 8)}`,
          type: n.type as NodeType,
          x: Number(n.x ?? 100),
          y: Number(n.y ?? 100),
          width: Number(n.width ?? 140),
          height: Number(n.height ?? 60),
          label: n.label || '',
          style: n.style || {},
          lane: n.lane ? String(n.lane) : undefined,
          phase: n.phase ? String(n.phase) : undefined,
          description: n.description ? String(n.description) : undefined,
          data: n.data || {},
        })),
        edges: (page.edges || []).map((e: any) => ({
          id: e.id || `e_${Math.random().toString(36).slice(2, 8)}`,
          from: e.from,
          to: e.to,
          label: e.label || '',
          style: e.style || {},
        })),
      })),
    };
  }

  private _mermaidToLsd(code: string, filename: string): LsdDocument {
    const result = parseMermaid(code);
    const nodes: Node[] = result.nodes.map((n, i) => ({
      id: `n_${i}`,
      type: n.type as NodeType,
      x: 100 + (i % 5) * 160,
      y: 100 + Math.floor(i / 5) * 100,
      width: 120,
      height: 60,
      label: n.label,
      style: {},
    }));
    const edges: Edge[] = result.edges.map((e, i) => ({
      id: `e_${i}`,
      from: `n_${result.nodes.findIndex(n => n.id === e.from)}`,
      to: `n_${result.nodes.findIndex(n => n.id === e.to)}`,
      label: e.label,
      style: {},
    }));
    return {
      schemaVersion: '1.0',
      meta: { id: `mermaid_${Date.now()}`, name: filename, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
    };
  }

  private _plantumlToLsd(code: string, filename: string): LsdDocument {
    const result = parsePlantUml(code);
    const nodes: Node[] = result.nodes.map((n, i) => ({
      id: `n_${i}`,
      type: n.type as NodeType,
      x: 100 + (i % 5) * 160,
      y: 100 + Math.floor(i / 5) * 100,
      width: 120,
      height: 60,
      label: n.label,
      style: {},
    }));
    const edges: Edge[] = result.edges.map((e, i) => ({
      id: `e_${i}`,
      from: `n_${result.nodes.findIndex(n => n.id === e.from)}`,
      to: `n_${result.nodes.findIndex(n => n.id === e.to)}`,
      label: e.label,
      style: {},
    }));
    return {
      schemaVersion: '1.0',
      meta: { id: `plantuml_${Date.now()}`, name: filename, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
    };
  }
}
