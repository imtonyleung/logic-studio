/**
 * ValidationReportPanel · 校验报告面板组件
 *
 * 显示语义校验和渲染自检的结果，支持：
 * - 按严重程度过滤
 * - 点击跳转到问题节点
 * - AI 一键修复建议
 */
import React, { useState, useCallback } from 'react';
import type { SemanticIssue, RuleCode } from '../model/semantic-validator';
import type { AuditIssue, AuditCode } from '../model/render-audit';

export type TabKey = 'semantic' | 'render';

interface ValidationReportPanelProps {
  semanticIssues?: SemanticIssue[];
  auditIssues?: AuditIssue[];
  onFix?: (issue: SemanticIssue) => void;
  onNavigate?: (nodeId: string) => void;
  onClose?: () => void;
}

const SEVERITY_CONFIG = {
  error: { label: '错误', color: 'var(--lsd-sem-security)', bg: 'var(--lsd-sem-security-fill)' },
  warning: { label: '警告', color: 'var(--lsd-sem-cloud)', bg: 'var(--lsd-sem-cloud-fill)' },
  info: { label: '提示', color: 'var(--lsd-sem-frontend)', bg: 'var(--lsd-sem-frontend-fill)' },
} as const;

const RULE_CODE_LABELS: Record<RuleCode, string> = {
  'wf-loop': '循环检测',
  'wf-dead-end': '流程断点',
  'wf-missing-terminator': '缺少终止节点',
  'wf-orphan-node': '孤立节点',
  'wf-gateway-balance': '网关不平衡',
  'arch-no-entry': '缺少入口',
  'arch-no-storage': '缺少存储',
  'arch-too-many-services': '服务节点过多',
  'sm-no-initial': '缺少初始状态',
  'sm-no-final': '缺少终止状态',
  'sm-no-event': '状态无事件',
  'seq-orphan-message': '孤儿消息',
  'seq-unpaired-message': '未配对消息',
  'wf-lane-empty': '空泳道',
  'wf-lane-overflow': '泳道越界',
  'wf-lane-head-clash': '节点撞泳道头',
  'wf-lane-gap': '泳道间距过小',
  'wf-lane-phase-overlap': '阶段重叠',
  'wf-lane-col-offset': '列位置偏差',
  'global-duplicate-id': 'ID 重复',
  'global-orphan-node': '孤立节点',
};

const AUDIT_CODE_LABELS: Record<AuditCode, string> = {
  'text-overflow': '文本溢出',
  'node-collision': '节点碰撞',
  'edge-node-intersect': '连线穿节点',
  'edge-crossing': '连线交叉',
  'low-contrast': '对比度低',
  'label-clipped': '标签裁剪',
  'overflow-boundary': '超出边界',
  'min-font-size': '字号过小',
  'clickable-area': '可点击面积',
};

export const ValidationReportPanel: React.FC<ValidationReportPanelProps> = ({
  semanticIssues = [],
  auditIssues = [],
  onFix,
  onNavigate,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('semantic');
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'error' | 'warning' | 'info'>('all');

  const handleFix = useCallback(
    (issue: SemanticIssue) => {
      onFix?.(issue);
    },
    [onFix]
  );

  const handleNavigate = useCallback(
    (nodeId: string) => {
      onNavigate?.(nodeId);
    },
    [onNavigate]
  );

  const filteredSemantic = filterSeverity === 'all'
    ? semanticIssues
    : semanticIssues.filter((i) => i.severity === filterSeverity);

  const filteredAudit = filterSeverity === 'all'
    ? auditIssues
    : auditIssues.filter((i) => i.severity === filterSeverity);

  const activeIssues = activeTab === 'semantic' ? filteredSemantic : filteredAudit;

  const errorCount = semanticIssues.filter((i) => i.severity === 'error').length +
    auditIssues.filter((i) => i.severity === 'error').length;
  const warningCount = semanticIssues.filter((i) => i.severity === 'warning').length +
    auditIssues.filter((i) => i.severity === 'warning').length;

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <span style={styles.title}>🔍 校验报告</span>
          <span style={{ fontSize: 12, padding: '2px 10px', borderRadius: 12, background: errorCount > 0 ? 'var(--lsd-sem-security)' : 'var(--lsd-sem-cloud)', color: '#fff', fontWeight: 500 }}>
            {errorCount} 错误 / {warningCount} 警告
          </span>
          {onClose && (
            <button onClick={onClose} style={styles.closeBtn}>✕</button>
          )}
        </div>
        {/* Tabs */}
        <div style={styles.tabs}>
          <button
            onClick={() => setActiveTab('semantic')}
            style={{ ...styles.tab, ...(activeTab === 'semantic' ? styles.tabActive : {}) }}
          >
            语义校验 ({semanticIssues.length})
          </button>
          <button
            onClick={() => setActiveTab('render')}
            style={{ ...styles.tab, ...(activeTab === 'render' ? styles.tabActive : {}) }}
          >
            渲染自检 ({auditIssues.length})
          </button>
        </div>
        {/* Severity Filter */}
        <div style={styles.filterRow}>
          <span style={styles.filterLabel}>过滤:</span>
          {(['all', 'error', 'warning', 'info'] as const).map((sev) => (
            <button
              key={sev}
              onClick={() => setFilterSeverity(sev)}
              style={{
                fontSize: 12,
                padding: '2px 10px',
                borderRadius: 12,
                border: '1px solid var(--lsd-border)',
                background: filterSeverity === sev ? 'var(--lsd-border-strong)' : 'var(--lsd-panel-solid)',
                cursor: 'pointer',
                ...(filterSeverity === sev ? { fontWeight: 500 } : {}),
                ...(sev !== 'all' ? { color: SEVERITY_CONFIG[sev].color, border: `1px solid ${SEVERITY_CONFIG[sev].color}` } : {}),
              }}
            >
              {sev === 'all' ? '全部' : SEVERITY_CONFIG[sev].label}
            </button>
          ))}
        </div>
      </div>

      {/* Issues List */}
      <div style={styles.issueList}>
        {activeIssues.length === 0 ? (
          <div style={styles.empty}>
            ✅ 暂无 {activeTab === 'semantic' ? '语义' : '渲染'} 问题
          </div>
        ) : (
          activeIssues.map((issue, idx) => {
            const config = SEVERITY_CONFIG[issue.severity];
            const label = 'ruleCode' in issue
              ? (RULE_CODE_LABELS[issue.ruleCode as RuleCode] ?? issue.ruleCode)
              : (AUDIT_CODE_LABELS[issue.code as AuditCode] ?? issue.code);
            const affectedIds = 'affectedIds' in issue ? issue.affectedIds : undefined;

            return (
              <div
                key={idx}
                style={{ ...styles.issueCard, borderLeft: `4px solid ${config.color}`, background: config.bg }}
              >
                <div style={styles.issueHeader}>
                  <span style={{ ...styles.severityBadge, color: config.color }}>
                    {config.label}
                  </span>
                  <span style={styles.ruleCode}>{label}</span>
                  {'fixable' in issue && issue.fixable && onFix && affectedIds?.[0] && (
                    <button
                      onClick={() => handleFix(issue as SemanticIssue)}
                      style={styles.fixBtn}
                    >
                      AI 修复
                    </button>
                  )}
                </div>
                <p style={styles.issueMessage}>{issue.message}</p>
                {affectedIds?.[0] && onNavigate && (
                  <button
                    onClick={() => handleNavigate(affectedIds[0]!)}
                    style={styles.navBtn}
                  >
                    定位到节点
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ── 样式 ──────────────────────────────────────────────── */

const styles: Record<string, React.CSSProperties> = {
  container: {
    position: 'absolute',
    top: 60,
    right: 16,
    width: 420,
    maxHeight: 'calc(100vh - 100px)',
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
    border: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column',
    zIndex: 1000,
    overflow: 'hidden',
  },
  header: {
    padding: '16px 20px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: 600,
    color: 'var(--lsd-text)',
  },

  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 16,
    cursor: 'pointer',
    color: 'var(--lsd-text-muted)',
    padding: '0 4px',
  },
  tabs: {
    display: 'flex',
    gap: 4,
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    padding: '6px 12px',
    fontSize: 13,
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    background: 'var(--lsd-bg)',
    cursor: 'pointer',
    color: 'var(--lsd-text-muted)',
  },
  tabActive: {
    background: 'var(--lsd-accent)',
    color: '#fff',
    borderColor: 'var(--lsd-accent)',
  },
  filterRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap' as const,
  },
  filterLabel: {
    fontSize: 12,
    color: 'var(--lsd-text-muted)',
  },
  filterBtn: {
    fontSize: 12,
    padding: '2px 10px',
    borderRadius: 12,
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-panel-solid)',
    cursor: 'pointer',
    color: 'var(--lsd-text)',
  },
  filterBtnActive: {
    background: 'var(--lsd-bg)',
    fontWeight: 500,
  },
  issueList: {
    flex: 1,
    overflowY: 'auto',
    padding: '12px 16px',
  },
  empty: {
    textAlign: 'center',
    padding: '32px 16px',
    color: 'var(--lsd-text-muted)',
    fontSize: 14,
  },
  issueCard: {
    padding: '12px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    marginBottom: 8,
    background: 'var(--lsd-bg)',
  },
  issueHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  severityBadge: {
    fontSize: 11,
    fontWeight: 600,
    padding: '1px 6px',
    borderRadius: 4,
    background: 'rgba(0,0,0,0.06)',
  },
  ruleCode: {
    fontSize: 11,
    color: 'var(--lsd-text-muted)',
    fontFamily: 'var(--lsd-font-mono)',
  },
  fixBtn: {
    marginLeft: 'auto',
    fontSize: 11,
    padding: '2px 8px',
    borderRadius: 4,
    border: '1px solid var(--lsd-accent)',
    background: 'var(--lsd-sem-frontend-fill)',
    color: 'var(--lsd-accent)',
    cursor: 'pointer',
  },
  issueMessage: {
    fontSize: 13,
    color: 'var(--lsd-text)',
    margin: '0 0 8px 0',
    lineHeight: 1.5,
  },
  navBtn: {
    fontSize: 12,
    padding: '2px 8px',
    borderRadius: 4,
    border: '1px solid var(--lsd-border-strong)',
    background: 'var(--lsd-bg)',
    color: 'var(--lsd-text)',
    cursor: 'pointer',
  },
};

export default ValidationReportPanel;
