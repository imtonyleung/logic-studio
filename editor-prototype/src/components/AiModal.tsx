/**
 * AiModal · AI 功能模态框
 *
 * 三个 Tab：
 * - Route A: 上传文档（.txt/.md/.docx）→ AI 生成流程图
 * - Route B: 输入指令 → AI 修改现有图 → Diff 对比 → 用户确认
 * - AI 审核: 分析当前图 → 展示问题列表 → 用户确认修复
 *
 * 质量门（P2 借鉴 fireworks 方法论）：
 * - Route A/B 结果自动跑三层校验（结构 + 语义 + 几何 lint）
 * - 质量问题展示在面板中，用户可一键「修复质量问题」
 * - 修复走后端 refine 端点，有界重生成（≤2 轮），诚实声明写入 meta
 */
import React, { useState, useCallback, useMemo } from 'react';
import { api } from '../api';
import { validateDocument } from '../model/validate';
import { validateSemantics } from '../model/semantic-validator';
import { lintGeometry } from '../render/geometry-lint';
import { pageToView } from '../bridge/to-view';
import type { LsdDocument } from '../model/types';
import type { AuditIssue } from '../model/render-audit';

interface Props {
  graphData: LsdDocument;
  onClose: () => void;
  onApplyGraph?: (newData: LsdDocument) => void;
  initialTab?: Tab;
  cachedAuditResult?: any;
  onAuditResultChange?: (result: any) => void;
}

type Tab = 'route-a' | 'route-b' | 'audit';

export function AiModal({ graphData, onClose, onApplyGraph, initialTab, cachedAuditResult, onAuditResultChange }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>(initialTab ?? 'route-a');

  // Route A state
  const [routeAFile, setRouteAFile] = useState<File | null>(null);
  const [routeAUploading, setRouteAUploading] = useState(false);
  const [routeAResult, setRouteAResult] = useState<LsdDocument | null>(null);

  // Route B state
  const [routeBInstruction, setRouteBInstruction] = useState('');
  const [routeBRunning, setRouteBRunning] = useState(false);
  const [routeBResult, setRouteBResult] = useState<LsdDocument | null>(null);
  const [routeBDiff, setRouteBDiff] = useState<string | null>(null);

  // Audit state（常驻回显：如果父级有缓存直接使用，绝不重复烧 Token）
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditResult, setAuditResult] = useState<{ issues: any[]; summary: any; suggestions: string[] } | null>(cachedAuditResult ?? null);
  const [auditApplied, setAuditApplied] = useState(false);
  const [optimizing, setOptimizing] = useState(false);

  // Quality Gate state (P2: 三层校验结果)
  const [qualityIssues, setQualityIssues] = useState<AuditIssue[]>([]);
  const [qualityRefining, setQualityRefining] = useState(false);
  const [qualityRefineCount, setQualityRefineCount] = useState(0);
  const [qualityRefineFeedback, setQualityRefineFeedback] = useState<string | null>(null);

  const canApply = activeTab === 'route-a' ? routeAResult : activeTab === 'route-b' ? routeBResult : false;

  // ── Route A ─────────────────────────────────────────────────────────────

  const handleRouteAUpload = async () => {
    if (!routeAFile) return;
    setRouteAUploading(true);
    setRouteAResult(null);
    try {
      const result = await api.ai.importFile(routeAFile);
      if (result.data?.pages) {
        handleRouteAResult(result.data as LsdDocument); // 自动跑三层质量门（结构+语义+几何）
      } else {
        alert(result.error || '导入失败，请检查文件格式');
      }
    } catch (e) {
      alert(`导入失败: ${(e as Error).message}`);
    } finally {
      setRouteAUploading(false);
    }
  };

  // ── Route B ─────────────────────────────────────────────────────────────

  const handleRouteBRun = async () => {
    if (!routeBInstruction.trim()) return;
    setRouteBRunning(true);
    setRouteBResult(null);
    setRouteBDiff(null);
    try {
      const result = await api.ai.routeB(graphData, routeBInstruction);
      if (result.data?.pages) {
        handleRouteBResult(result.data as LsdDocument); // 自动跑三层质量门
        setRouteBDiff(computeDiff(graphData, result.data as LsdDocument));
      } else {
        alert(result.error || 'AI 处理失败');
      }
    } catch (e) {
      alert(`处理失败: ${(e as Error).message}`);
    } finally {
      setRouteBRunning(false);
    }
  };

  // ── Audit ───────────────────────────────────────────────────────────────

  const handleAudit = async () => {
    setAuditRunning(true);
    setAuditResult(null);
    setAuditApplied(false);
    try {
      const result = await api.ai.audit(graphData);
      if (result.data) {
        let auditData = result.data;
        // 前端二次容错：若大模型返回了 markdown 包裹的 JSON 被放进了 suggestions
        if (
          (!auditData.issues || auditData.issues.length === 0) &&
          auditData.suggestions?.length === 1 &&
          typeof auditData.suggestions[0] === 'string' &&
          auditData.suggestions[0].includes('{')
        ) {
          try {
            const rawStr = auditData.suggestions[0].replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
            const m = rawStr.match(/\{[\s\S]*\}/);
            if (m) {
              const parsed = JSON.parse(m[0]);
              if (parsed.issues || parsed.summary) {
                auditData = {
                  issues: Array.isArray(parsed.issues) ? parsed.issues : [],
                  suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
                  summary: parsed.summary || {
                    errors: (parsed.issues || []).filter((i: any) => i.severity === 'error').length,
                    warnings: (parsed.issues || []).filter((i: any) => i.severity === 'warning').length,
                    infos: (parsed.issues || []).filter((i: any) => i.severity === 'info').length,
                  },
                };
              }
            }
          } catch (_e) {}
        }
        setAuditResult(auditData);
        onAuditResultChange?.(auditData);
      } else {
        alert(result.error || '审核失败');
      }
    } catch (e) {
      alert(`审核失败: ${(e as Error).message}`);
    } finally {
      setAuditRunning(false);
    }
  };

  /** 一键按审核建议自动优化流程图 */
  const handleAutoOptimize = async () => {
    if (!auditResult) return;
    setOptimizing(true);
    try {
      const issueTexts = (auditResult.issues || []).map((i: any, idx: number) => `${idx + 1}. [${i.severity}] ${i.message}`);
      const sugTexts = (auditResult.suggestions || []).map((s: any, idx: number) => `${idx + 1}. ${s}`);
      const prompt = `请严格按照以下审核问题清单和改进建议，对当前流程图进行全面优化并修复所有缺陷：\n` +
        `【发现的问题】：\n${issueTexts.join('\n')}\n` +
        `【优化建议】：\n${sugTexts.join('\n')}\n` +
        `要求：1. 条件分支必须由决策菱形引出；2. 规范结束节点流转；3. 保持原有业务步骤完整；4. 输出合法纯 JSON。`;

      setRouteBInstruction(prompt);
      setActiveTab('route-b');
      setRouteBRunning(true);
      setRouteBResult(null);
      setRouteBDiff(null);

      const result = await api.ai.routeB(graphData, prompt);
      if (result.data?.pages) {
        handleRouteBResult(result.data as LsdDocument);
        setRouteBDiff(computeDiff(graphData, result.data as LsdDocument));
      } else {
        alert(result.error || 'AI 自动优化失败');
      }
    } catch (e) {
      alert(`自动优化出错: ${(e as Error).message}`);
    } finally {
      setOptimizing(false);
      setRouteBRunning(false);
    }
  };

  // ── Quality Gate（P2: 三层校验 + refine 修复） ─────────────────────────

  /** 对 LsdDocument 跑三层校验，返回前端质量 issues */
  const runQualityGate = useCallback((doc: LsdDocument): AuditIssue[] => {
    const issues: AuditIssue[] = [];
    try {
      // 1. 结构校验
      const struct = validateDocument(doc);
      if (!struct.valid) {
        for (const err of struct.errors) {
          issues.push({ code: 'node-collision' as any, severity: 'error', message: err.message, path: err.path ?? 'document', affectedIds: [] });
        }
      }
      // 2. 语义校验
      if (doc.pages?.[0]) {
        const semantic = validateSemantics(doc.pages[0]);
        if (semantic.issues) {
          for (const iss of semantic.issues) {
            issues.push({ code: 'node-collision' as any, severity: iss.severity, message: iss.message, path: iss.path, affectedIds: iss.affectedIds ?? [] });
          }
        }
      }
      // 3. 几何 lint
      if (doc.pages?.[0]) {
        const { nodes, edges } = pageToView(doc.pages[0]);
        const geom = lintGeometry(nodes, edges);
        if (geom.issues) {
          for (const iss of geom.issues) {
            issues.push(iss);
          }
        }
      }
    } catch (e) {
      // 校验器异常不影响生成结果显示
      console.warn('Quality Gate error:', e);
    }
    return issues;
  }, []);

  /** 自动在 Route A 结果上跑质量门 */
  const handleRouteAResult = useCallback((result: LsdDocument) => {
    setRouteAResult(result);
    const issues = runQualityGate(result);
    setQualityIssues(issues);
    setQualityRefineCount(0);
    setQualityRefineFeedback(null);
  }, [runQualityGate]);

  /** 自动在 Route B 结果上跑质量门 */
  const handleRouteBResult = useCallback((result: LsdDocument) => {
    setRouteBResult(result);
    const issues = runQualityGate(result);
    setQualityIssues(issues);
    setQualityRefineCount(0);
    setQualityRefineFeedback(null);
  }, [runQualityGate]);

  /** 修复质量问题：携带 issue 清单走后端 refine 端点，≤2 轮 */
  const handleRefineQuality = useCallback(async () => {
    if (qualityRefining) return;
    if (qualityRefineCount >= 2) return; // 有界修复上限（≤2 轮）
    const currentData = activeTab === 'route-a' ? routeAResult : routeBResult;
    if (!currentData) return;

    setQualityRefining(true);
    setQualityRefineFeedback(null);
    try {
      const result = await api.ai.refine(
        currentData,
        qualityIssues.map((i) => ({ code: i.code, severity: i.severity, message: i.message })),
        qualityRefineCount,
      );
      if (result.data?.pages) {
        const refined = result.data as LsdDocument;
        const newIssues = runQualityGate(refined);
        const newCount = qualityRefineCount + 1;
        setQualityRefineCount(newCount);

        if (activeTab === 'route-a') {
          setRouteAResult(refined);
        } else {
          setRouteBResult(refined);
        }
        setQualityIssues(newIssues);

        // 手动逐轮修复：每点一次走一轮；无 setTimeout 自动续轮
        // （自动续轮会因闭包捕获旧 qualityRefineCount 而无限循环烧 token）
        if (newIssues.length === 0) {
          setQualityRefineFeedback('✅ 质量问题已全部修复');
        } else if (newCount >= 2) {
          setQualityRefineFeedback(`⚠️ 已尝试 ${newCount} 轮修复，剩余 ${newIssues.length} 项无法自动修复，请人工检查后手动调整`);
        } else {
          setQualityRefineFeedback(`🔄 第 ${newCount} 轮完成，剩余 ${newIssues.length} 项，可再次点击「修复质量问题」继续`);
        }
      } else {
        setQualityRefineFeedback(result.error || '修复失败');
      }
    } catch (e) {
      setQualityRefineFeedback(`修复出错: ${(e as Error).message}`);
    } finally {
      setQualityRefining(false);
    }
  }, [activeTab, routeAResult, routeBResult, qualityIssues, qualityRefineCount, qualityRefining, runQualityGate]);

  // ── Diff computation ────────────────────────────────────────────────────

  function computeDiff(oldGraph: LsdDocument, newGraph: LsdDocument): string {
    const oldNodes = new Set(oldGraph.pages?.[0]?.nodes?.map(n => n.id) ?? []);
    const newNodes = new Set(newGraph.pages?.[0]?.nodes?.map(n => n.id) ?? []);
    const added = [...newNodes].filter(id => !oldNodes.has(id));
    const removed = [...oldNodes].filter(id => !newNodes.has(id));

    const lines: string[] = [];
    if (added.length > 0) lines.push(`+ 新增节点: ${added.join(', ')}`);
    if (removed.length > 0) lines.push(`- 删除节点: ${removed.join(', ')}`);
    if (lines.length === 0) lines.push('无节点变更（可能仅有样式或标签修改）');
    return lines.join('\n');
  }

  // ── Apply ───────────────────────────────────────────────────────────────

  const handleApply = () => {
    const target = activeTab === 'route-a' ? routeAResult : routeBResult;
    if (target && onApplyGraph) {
      onApplyGraph(target);
      onClose();
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={styles.header}>
          <h2 style={styles.title}>AI 助手</h2>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Tabs */}
        <div style={styles.tabs}>
          {(['route-a', 'route-b', 'audit'] as Tab[]).map((tab) => (
            <button
              key={tab}
              style={{ ...styles.tab, ...(activeTab === tab ? styles.tabActive : {}) }}
              onClick={() => setActiveTab(tab)}
            >
              {tab === 'route-a' && '📄 文档出图'}
              {tab === 'route-b' && '💬 AI 指令改图'}
              {tab === 'audit' && '🔍 流程质检与审核'}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={styles.content}>
          {activeTab === 'route-a' && (
            <RouteATab
              file={routeAFile}
              setFile={setRouteAFile}
              uploading={routeAUploading}
              result={routeAResult}
              onUpload={handleRouteAUpload}
            />
          )}
          {activeTab === 'route-b' && (
            <RouteBTab
              instruction={routeBInstruction}
              setInstruction={setRouteBInstruction}
              running={routeBRunning}
              result={routeBResult}
              diff={routeBDiff}
              onRun={handleRouteBRun}
            />
          )}
          {activeTab === 'audit' && (
            <AuditTab
              running={auditRunning}
              optimizing={optimizing}
              result={auditResult}
              onAudit={handleAudit}
              onAutoOptimize={handleAutoOptimize}
            />
          )}
          {((activeTab === 'route-a' && routeAResult) || (activeTab === 'route-b' && routeBResult)) && (
            <QualityGatePanel
              issues={qualityIssues}
              refining={qualityRefining}
              refineCount={qualityRefineCount}
              feedback={qualityRefineFeedback}
              onRefine={handleRefineQuality}
            />
          )}
        </div>

        {/* Footer */}
        {(activeTab === 'route-a' || activeTab === 'route-b') && canApply && (
          <div style={styles.footer}>
            <button style={styles.applyBtn} onClick={handleApply}>
              应用修改
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Route A Sub-component ──────────────────────────────────────────────────

interface RouteATabProps {
  file: File | null;
  setFile: (f: File | null) => void;
  uploading: boolean;
  result: LsdDocument | null;
  onUpload: () => void;
}

function RouteATab({ file, setFile, uploading, result, onUpload }: RouteATabProps) {
  return (
    <div>
      <p style={styles.desc}>上传业务文档或图纸（.pdf / .docx / .md / .txt / 图片），AI 将解析内容并自动生成流程图。</p>
      <div style={styles.uploadArea}>
        <input
          type="file"
          accept=".txt,.md,.docx,.pdf,.png,.jpg,.jpeg,.webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          style={styles.fileInput}
        />
        {file && <span style={styles.fileName}>{file.name}</span>}
      </div>
      <button
        style={{ ...styles.primaryBtn, ...(uploading ? styles.disabledBtn : {}) }}
        onClick={onUpload}
        disabled={!file || uploading}
      >
        {uploading ? 'AI 生成中...' : '生成流程图'}
      </button>
      {result && (
        <div style={styles.resultBox}>
          <div style={styles.resultHeader}>✅ 生成成功</div>
          <div style={styles.resultMeta}>
            {result.pages?.[0]?.nodes?.length ?? 0} 个节点，{result.pages?.[0]?.edges?.length ?? 0} 条边
          </div>
        </div>
      )}
    </div>
  );
}

// ── Route B Sub-component ──────────────────────────────────────────────────

interface RouteBTabProps {
  instruction: string;
  setInstruction: (s: string) => void;
  running: boolean;
  result: LsdDocument | null;
  diff: string | null;
  onRun: () => void;
}

function RouteBTab({ instruction, setInstruction, running, result, diff, onRun }: RouteBTabProps) {
  return (
    <div>
      <p style={styles.desc}>描述你想如何修改当前流程图，AI 将生成修改后的版本供你确认。</p>
      <textarea
        style={styles.textarea}
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        placeholder="例如：添加一个「审批」判断节点，如果通过则进入「执行」，否则回到「准备」..."
        rows={4}
      />
      <button
        style={{ ...styles.primaryBtn, ...(running ? styles.disabledBtn : {}) }}
        onClick={onRun}
        disabled={!instruction.trim() || running}
      >
        {running ? 'AI 处理中...' : 'AI 修改'}
      </button>
      {diff && (
        <div style={styles.diffBox}>
          <div style={styles.diffHeader}>📊 变更预览</div>
          <pre style={styles.diffPre}>{diff}</pre>
        </div>
      )}
      {result && (
        <div style={styles.resultBox}>
          <div style={styles.resultHeader}>✅ 修改完成</div>
          <div style={styles.resultMeta}>
            {result.pages?.[0]?.nodes?.length ?? 0} 个节点，{result.pages?.[0]?.edges?.length ?? 0} 条边
          </div>
        </div>
      )}
    </div>
  );
}

// ── Audit Sub-component ────────────────────────────────────────────────────

interface AuditTabProps {
  running: boolean;
  optimizing?: boolean;
  result: { issues: any[]; summary: any; suggestions: string[] } | null;
  onAudit: () => void;
  onAutoOptimize?: () => void;
}

function AuditTab({ running, optimizing, result, onAudit, onAutoOptimize }: AuditTabProps) {
  if (!result) {
    return (
      <div>
        <p style={styles.desc}>对当前流程图进行完整性、规范性、逻辑性审核。</p>
        <button
          style={{ ...styles.primaryBtn, ...(running ? styles.disabledBtn : {}) }}
          onClick={onAudit}
          disabled={running}
        >
          {running ? 'AI 审核中...' : '开始审核'}
        </button>
      </div>
    );
  }

  const severityColor: Record<string, string> = {
    error: 'var(--lsd-sem-security, #E5484D)',
    warning: 'var(--lsd-sem-cloud, #F59E0B)',
    info: 'var(--lsd-sem-frontend, #5fb7c4)',
  };

  return (
    <div>
      <div style={styles.auditSummary}>
        <span style={{ color: severityColor['error'] }}>
          🔴 {result.summary?.errors ?? 0} 错误
        </span>
        <span style={{ color: severityColor['warning'] }}>
          🟡 {result.summary?.warnings ?? 0} 警告
        </span>
        <span style={{ color: severityColor['info'] }}>
          🔵 {result.summary?.infos ?? 0} 提示
        </span>
      </div>
      {result.issues?.length > 0 && (
        <div style={styles.issuesList}>
          {result.issues.map((issue: any, i: number) => (
            <div key={i} style={{ ...styles.issueCard, borderLeft: `4px solid ${severityColor[issue.severity] ?? '#94a3b8'}` }}>
              <div style={styles.issueHeader}>
                <span style={{ fontSize: 11, fontWeight: 600, color: severityColor[issue.severity] ?? '#94a3b8', textTransform: 'uppercase' }}>
                  {issue.severity}
                </span>
                {issue.type && <span style={styles.issueType}>{issue.type}</span>}
              </div>
              <div style={styles.issueMessage}>{issue.message}</div>
            </div>
          ))}
        </div>
      )}
      {result.suggestions?.length > 0 && (
        <div style={styles.suggestionsBox}>
          <div style={styles.suggestionsTitle}>💡 建议</div>
          <ul style={styles.suggestionsList}>
            {result.suggestions.map((s: string, i: number) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 质检结果行动栏：一键按建议自动优化 */}
      <div style={{ display: 'flex', gap: 10, marginTop: 18, borderTop: '1px solid var(--lsd-border)', paddingTop: 16 }}>
        <button
          style={{
            flex: 1,
            background: 'var(--lsd-accent, #3B82F6)',
            color: '#fff',
            border: 'none',
            borderRadius: 'var(--lsd-radius-sm, 6px)',
            padding: '10px 16px',
            fontSize: 14,
            fontWeight: 600,
            cursor: running || optimizing ? 'not-allowed' : 'pointer',
            opacity: running || optimizing ? 0.6 : 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
          disabled={running || optimizing}
          onClick={onAutoOptimize}
        >
          {optimizing ? 'AI 正在自动优化修复流程图...' : '✨ 一键按建议自动优化流程图'}
        </button>
        <button
          style={{
            background: 'transparent',
            color: 'var(--lsd-text-muted, #64748b)',
            border: '1px solid var(--lsd-border, #cbd5e1)',
            borderRadius: 'var(--lsd-radius-sm, 6px)',
            padding: '10px 14px',
            fontSize: 13,
            cursor: running || optimizing ? 'not-allowed' : 'pointer',
          }}
          disabled={running || optimizing}
          onClick={onAudit}
        >
          🔄 重新审核
        </button>
      </div>
    </div>
  );
}

// ── Quality Gate Panel（P2: 三层校验结果展示 + 有界修复入口）──────────────

interface QualityGatePanelProps {
  issues: AuditIssue[];
  refining: boolean;
  refineCount: number;
  feedback: string | null;
  onRefine: () => void;
}

function QualityGatePanel({ issues, refining, refineCount, feedback, onRefine }: QualityGatePanelProps) {
  const severityColor: Record<string, string> = {
    error: 'var(--lsd-sem-security, #E5484D)',
    warning: 'var(--lsd-sem-cloud, #F59E0B)',
    info: 'var(--lsd-sem-frontend, #5fb7c4)',
  };
  const errs = issues.filter((i) => i.severity === 'error').length;
  const warns = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;

  // 无任何问题：绿条通过，不展示修复按钮
  if (issues.length === 0) {
    return (
      <div style={styles.qualityPanel}>
        <div style={{ ...styles.resultHeader, color: 'var(--lsd-sem-success, #10B981)' }}>
          🛡️ 质量门通过
        </div>
        <div style={styles.qualityMeta}>结构 / 语义 / 几何三层校验无 error、无 warning。可点击下方「应用修改」。</div>
      </div>
    );
  }

  const reachedLimit = refineCount >= 2;

  return (
    <div style={styles.qualityPanel}>
      <div style={styles.qualityHeader}>
        <span>🛡️ 质量门（三层校验：结构 / 语义 / 几何）</span>
        <span style={{ fontSize: 12, fontWeight: 600 }}>
          <span style={{ color: severityColor['error'] }}>🔴 {errs} </span>
          <span style={{ color: severityColor['warning'] }}>🟡 {warns} </span>
          <span style={{ color: severityColor['info'] }}>🔵 {infos}</span>
        </span>
      </div>
      <div style={styles.qualityList}>
        {issues.map((iss, i) => (
          <div
            key={i}
            style={{ ...styles.issueCard, borderLeft: `4px solid ${severityColor[iss.severity] ?? '#94a3b8'}` }}
          >
            <div style={styles.issueMessage}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: severityColor[iss.severity] ?? '#94a3b8',
                  textTransform: 'uppercase',
                  marginRight: 8,
                }}
              >
                {iss.severity}
              </span>
              {iss.message}
            </div>
          </div>
        ))}
      </div>
      {feedback && <div style={styles.qualityFeedback}>{feedback}</div>}
      <button
        style={{ ...styles.refineBtn, ...(refining || reachedLimit ? styles.disabledBtn : {}) }}
        onClick={onRefine}
        disabled={refining || reachedLimit}
      >
        {refining ? 'AI 修复中...' : reachedLimit ? '已达修复上限（2 轮）' : `修复质量问题（第 ${refineCount + 1}/2 轮）`}
      </button>
    </div>
  );
}

// ── Shared Styles ──────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
  },
  modal: {
    background: 'var(--lsd-panel-solid, #fff)',
    borderRadius: 'var(--lsd-radius-md, 12px)',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
    width: '90%',
    maxWidth: 600,
    maxHeight: '85vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '20px 24px',
    borderBottom: '1px solid var(--lsd-border, #e2e8f0)',
  },
  title: {
    fontSize: 18,
    fontWeight: 700,
    color: 'var(--lsd-text, #1e293b)',
    margin: 0,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 18,
    cursor: 'pointer',
    color: 'var(--lsd-text-muted, #64748b)',
    padding: '0 4px',
  },
  tabs: {
    display: 'flex',
    gap: 4,
    padding: '16px 24px 0',
    borderBottom: '1px solid var(--lsd-border, #e2e8f0)',
  },
  tab: {
    flex: 1,
    padding: '10px 16px',
    fontSize: 13,
    border: '1px solid var(--lsd-border, #e2e8f0)',
    borderBottom: 'none',
    borderRadius: 'var(--lsd-radius-sm, 8px) var(--lsd-radius-sm, 8px) 0 0',
    background: 'var(--lsd-bg-subtle, #f8fafc)',
    cursor: 'pointer',
    color: 'var(--lsd-text-muted, #64748b)',
    transition: 'all 0.15s',
  },
  tabActive: {
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    borderColor: 'var(--lsd-accent, #5fb7c4)',
    fontWeight: 600,
  },
  content: {
    padding: '24px',
    overflowY: 'auto',
    flex: 1,
  },
  desc: {
    fontSize: 14,
    color: 'var(--lsd-text-muted, #64748b)',
    marginBottom: 16,
    lineHeight: 1.6,
  },
  uploadArea: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '16px',
    border: '2px dashed var(--lsd-border, #e2e8f0)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    marginBottom: 16,
  },
  fileInput: {
    fontSize: 14,
  },
  fileName: {
    fontSize: 13,
    color: 'var(--lsd-text, #1e293b)',
    fontStyle: 'italic',
  },
  textarea: {
    width: '100%',
    padding: '12px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    fontSize: 14,
    color: 'var(--lsd-text, #1e293b)',
    background: 'var(--lsd-bg, #fff)',
    resize: 'vertical',
    outline: 'none',
    fontFamily: 'inherit',
    lineHeight: 1.6,
    marginBottom: 16,
  },
  primaryBtn: {
    padding: '12px 24px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    marginBottom: 16,
  },
  disabledBtn: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  resultBox: {
    padding: '16px',
    background: 'var(--lsd-sem-success-fill, #ECFDF5)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-sem-success, #10B981)',
  },
  resultHeader: {
    fontSize: 14,
    fontWeight: 600,
    color: 'var(--lsd-sem-success, #10B981)',
    marginBottom: 4,
  },
  resultMeta: {
    fontSize: 13,
    color: 'var(--lsd-text-muted, #64748b)',
  },
  diffBox: {
    padding: '16px',
    background: 'var(--lsd-bg-subtle, #f8fafc)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    marginBottom: 16,
  },
  diffHeader: {
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
    marginBottom: 8,
  },
  diffPre: {
    fontSize: 12,
    fontFamily: 'var(--lsd-font-mono, monospace)',
    color: 'var(--lsd-text-muted, #64748b)',
    margin: 0,
    whiteSpace: 'pre-wrap',
    lineHeight: 1.6,
  },
  auditSummary: {
    display: 'flex',
    gap: 24,
    marginBottom: 16,
    padding: '16px',
    background: 'var(--lsd-bg-subtle, #f8fafc)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
  },
  issuesList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    marginBottom: 16,
    maxHeight: 300,
    overflowY: 'auto',
  },
  issueCard: {
    padding: '12px',
    background: 'var(--lsd-bg, #fff)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
  },
  issueHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  issueType: {
    fontSize: 11,
    color: 'var(--lsd-text-muted, #94a3b8)',
    fontFamily: 'var(--lsd-font-mono, monospace)',
  },
  issueMessage: {
    fontSize: 13,
    color: 'var(--lsd-text, #1e293b)',
    lineHeight: 1.5,
  },
  suggestionsBox: {
    padding: '16px',
    background: 'var(--lsd-sem-frontend-fill, #EFF6FF)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-sem-frontend, #3B82F6)',
  },
  suggestionsTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--lsd-sem-frontend, #3B82F6)',
    marginBottom: 8,
  },
  suggestionsList: {
    margin: 0,
    paddingLeft: 20,
    fontSize: 13,
    color: 'var(--lsd-text-muted, #64748b)',
    lineHeight: 1.8,
  },
  footer: {
    padding: '16px 24px',
    borderTop: '1px solid var(--lsd-border, #e2e8f0)',
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 12,
  },
  applyBtn: {
    padding: '10px 24px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  qualityPanel: {
    padding: '16px',
    background: 'var(--lsd-bg-subtle, #f8fafc)',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: '1px solid var(--lsd-border, #e2e8f0)',
    marginTop: 16,
  },
  qualityHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--lsd-text, #1e293b)',
    marginBottom: 10,
  },
  qualityMeta: {
    fontSize: 13,
    color: 'var(--lsd-text-muted, #64748b)',
    marginTop: 4,
  },
  qualityList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginBottom: 10,
    maxHeight: 160,
    overflowY: 'auto',
  },
  qualityFeedback: {
    fontSize: 13,
    marginBottom: 10,
    color: 'var(--lsd-text, #1e293b)',
  },
  refineBtn: {
    padding: '8px 16px',
    borderRadius: 'var(--lsd-radius-sm, 8px)',
    border: 'none',
    background: 'var(--lsd-accent, #5fb7c4)',
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
};

export default AiModal;
