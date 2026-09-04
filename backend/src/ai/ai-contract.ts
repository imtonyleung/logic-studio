/**
 * AI 生成前输入契约（P2-① · 借鉴 fireworks semantic_contracts 的 fail-closed）
 *
 * 原则：出图前先校验输入是否携带生成该 diagramType 所需的关键事实；
 * 缺关键事实（error）→ 拒绝生成并返回「需补信息清单」，不调用 LLM、不烧 token；
 * 弱信号（warning）→ 放行但把提示带给模型（不编造缺失内容）。
 *
 * 全部为确定性启发式（无 LLM 判断），纯函数无依赖，可离线单测。
 * 落点说明：Route A 的文档文本只在后端 docParse 之后存在（.docx 亦在此层），
 * 故契约放在后端 ai.service 调用 LLM 之前，而非前端。
 */

export type AIContractMode = 'route-a' | 'route-b';

export type ContractSeverity = 'error' | 'warning' | 'info';

export type ContractCode =
  | 'doc-empty' // Route A：文档为空/纯空白
  | 'doc-too-short' // Route A：有效内容过短，不足以提取流程事实
  | 'doc-no-flow-signals' // Route A：未检测到流程性描述（编号/箭头/流程连词）
  | 'instr-empty' // Route B：指令为空
  | 'instr-not-actionable'; // Route B：指令缺少明确操作意图（动词）

export interface ContractIssue {
  code: ContractCode;
  severity: ContractSeverity;
  message: string;
  /** 给用户的补信息建议（error 时的「需补信息清单」项） */
  fixHint?: string;
}

export interface ContractReport {
  mode: AIContractMode;
  /** errors === 0（warning/info 不阻断，仅提示） */
  valid: boolean;
  errors: number;
  warnings: number;
  issues: ContractIssue[];
}

/* ── 确定性信号表 ─────────────────────────────────────────────────── */

/** 流程性描述信号：箭头 / 编号步骤 / 流程连词 */
const FLOW_PATTERNS: RegExp[] = [
  /[→➔➡⇒⟶]|->|-->|=>/u, // 箭头
  /(^|\n)\s*(?:第?[一二三四五六七八九十百\d]+[步环节]|[①②③④⑤⑥⑦⑧⑨⑩]|\d+[.、)）])\s*[^\n。]{2,}/u, // 编号步骤
  /先|然后|接着|再|其次|最后|如果|若|否则|当|一旦|判断|是否|成功|失败|返回|重复|循环|直到/u, // 流程连词
];

/** Route B 指令的操作动词（命中其一即视为可执行意图） */
const ACTION_VERBS =
  '添加|新增|插入|创建|画|补|删除|移除|去掉|清空|修改|改|调整|移动|拖|重排|对齐|分布|连接|连|断开|拆分|合并|组合|改名|重命名|改色|改颜色|换色|放大|缩小|复制|粘贴|补充|换|优化|美化|整理|排版|布局|转为|转换|加粗|居中|展开|折叠';

const ACTION_VERB_RE = new RegExp(ACTION_VERBS, 'u');

/** 去空白后的有效字符数 */
function effectiveLen(text: string): number {
  return text.replace(/\s/g, '').length;
}

function hasFlowSignal(text: string): boolean {
  return FLOW_PATTERNS.some((re) => re.test(text));
}

/* ── Route A：文档 → 图 ───────────────────────────────────────────── */

export function checkRouteAContract(rawText: string): ContractReport {
  const text = (rawText ?? '').trim();
  const issues: ContractIssue[] = [];

  if (text.length === 0) {
    issues.push({
      code: 'doc-empty',
      severity: 'error',
      message: '文档为空或仅包含空白字符',
      fixHint: '请上传包含流程步骤的文档（如：用户下单 → 系统校验 → 支付 → 发货）',
    });
    return finish('route-a', issues);
  }

  const len = effectiveLen(text);
  if (len < 20) {
    issues.push({
      code: 'doc-too-short',
      severity: 'error',
      message: `有效内容过短（仅 ${len} 字），不足以提取流程事实`,
      fixHint: '请补充具体步骤，建议用「动作对象 + 动作」的步骤式描述，例如：用户下单 → 系统校验 → 支付 → 发货',
    });
  } else if (len < 60) {
    issues.push({
      code: 'doc-too-short',
      severity: 'warning',
      message: `内容较短（${len} 字），仅能生成简略流程`,
      fixHint: '若业务过程更复杂，请补充更多步骤或分支（如“如果…则…”）',
    });
  }

  if (!hasFlowSignal(text)) {
    issues.push({
      code: 'doc-no-flow-signals',
      severity: issues.some((i) => i.severity === 'error') ? 'info' : 'warning',
      message: '未检测到明显的流程性描述（编号步骤 / 箭头 / “先…然后…如果…”等），生成结果可能偏离真实过程',
      fixHint: '建议用步骤式文字或流程连词描述业务过程，以便准确出图',
    });
  }

  return finish('route-a', issues);
}

/* ── Route B：指令 → 改图 ─────────────────────────────────────────── */

export function checkRouteBContract(rawInstruction: string): ContractReport {
  const instruction = (rawInstruction ?? '').trim();
  const issues: ContractIssue[] = [];

  if (instruction.length === 0) {
    issues.push({
      code: 'instr-empty',
      severity: 'error',
      message: '指令为空',
      fixHint: '请描述你想对当前图做什么，例如：把“支付”节点改成菱形判断',
    });
    return finish('route-b', issues);
  }

  if (!ACTION_VERB_RE.test(instruction)) {
    issues.push({
      code: 'instr-not-actionable',
      severity: 'warning',
      message: '未检测到明确操作意图（如 添加/删除/移动/连接…），AI 可能无法理解要做什么',
      fixHint: '请给出动作，例如：在“登录”后添加一个“校验权限”节点',
    });
  }

  return finish('route-b', issues);
}

/* ── 汇总 ─────────────────────────────────────────────────────────── */

function finish(mode: AIContractMode, issues: ContractIssue[]): ContractReport {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  return { mode, valid: errors === 0, errors, warnings, issues };
}

/** 统一入口：按 mode 分派 */
export function checkAiContract(
  mode: AIContractMode,
  input: { text?: string; instruction?: string },
): ContractReport {
  if (mode === 'route-a') return checkRouteAContract(input.text ?? '');
  return checkRouteBContract(input.instruction ?? '');
}

/** 取需补信息清单（error 项的 fixHint/message），供拒绝信息使用 */
export function missingFactHints(report: ContractReport): string {
  return report.issues
    .filter((i) => i.severity === 'error')
    .map((i) => i.fixHint ?? i.message)
    .join('；');
}

/**
 * 取弱信号提示清单（warning 项），供放行时透传给模型。
 * 设计意图（见文件头）：warning 不阻断，但必须「把提示带给模型」，
 * 让模型知道输入可能信息不足、缺失处应标注占位而非编造。
 */
export function warningHints(report: ContractReport): string {
  return report.issues
    .filter((i) => i.severity === 'warning')
    .map((i) => i.message + (i.fixHint ? `（${i.fixHint}）` : ''))
    .join('；');
}
