/**
 * lsd-model · 深校验器
 *
 * 对解析后的文档做结构级校验：
 * - schemaVersion 兼容性（错误/警告级）
 * - 元信息必填与格式
 * - 节点：ID 唯一、几何合法、type 已知
 * - 连线：from/to 指向存在的节点、端口引用存在
 * - 分组/图层引用存在
 *
 * 校验结果不阻断渲染（容忍性加载），但阻断不安全保存（保存前必须 valid）。
 */
import type {
  Node, Edge, NodeType,
} from './types';
import { checkSchemaVersion } from './migrate';
import { hasSymbolDef } from '../render/symbols';

export type Severity = 'error' | 'warning';

export type ValidationCode =
  | 'schema.version.unsupported'
  | 'schema.version.unknown'
  | 'meta.id.invalid'
  | 'meta.name.invalid'
  | 'meta.time.invalid'
  | 'pages.empty'
  | 'page.name.invalid'
  | 'node.id.invalid'
  | 'node.id.duplicate'
  | 'node.type.unknown'
  | 'node.geometry.invalid'
  | 'node.label.missing'
  | 'edge.id.invalid'
  | 'edge.id.duplicate'
  | 'edge.endpoint.invalid'
  | 'edge.port.missing'
  | 'group.node.missing'
  | 'layer.node.missing';

export interface ValidationIssue {
  /** 如 pages[0].nodes[3].id */
  path: string;
  severity: Severity;
  code: ValidationCode;
  message: string;
}

export interface ValidationReport {
  valid: boolean;
  issues: ValidationIssue[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

/* ── 基础断言 ─────────────────────────────────────────── */

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}
function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
function isIsoTime(v: unknown): boolean {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

/** Schema 已知节点类型集合 */
const KNOWN_NODE_TYPES = new Set<NodeType>([
  'rect', 'roundRect', 'diamond', 'hexagon', 'circle', 'cylinder', 'page', 'cloud',
  'database', 'image', 'process', 'decision', 'terminator', 'data', 'document',
  'manualOperation', 'predefinedProcess', 'card', 'tape', 'actor', 'boundary',
  'entity', 'relationship', 'useCase', 'activity', 'state', 'message', 'lifeseline',
  'selfContainedSystem', 'externalEntity', 'zone',
  'internet', 'firewall', 'router', 'switch', 'server', 'laptop', 'phone',
  'svc_frontend', 'svc_backend', 'svc_database', 'svc_cloud', 'svc_security', 'svc_message', 'svc_external',
  'connector', 'offPageConnector',
  'lifeline', 'activation', 'combinedFragment', 'destruction',
  'initial', 'final', 'choice', 'forkJoin', 'compositeState',
]);

/* ── 校验器 ───────────────────────────────────────────── */

export function validateDocument(input: unknown): ValidationReport {
  const issues: ValidationIssue[] = [];

  if (!isRecord(input)) {
    issues.push({
      path: '$',
      severity: 'error',
      code: 'schema.version.unsupported',
      message: '文档根节点必须是 JSON 对象。',
    });
    return buildReport(issues);
  }

  /* schemaVersion */
  const version = checkSchemaVersion(input.schemaVersion);
  if (!version.compatible) {
    issues.push({
      path: '$.schemaVersion',
      severity: 'error',
      code: 'schema.version.unsupported',
      message: version.action,
    });
  } else if (version.action.startsWith('文档为 v1.')) {
    issues.push({
      path: '$.schemaVersion',
      severity: 'warning',
      code: 'schema.version.unknown',
      message: version.action,
    });
  }

  /* meta */
  const meta = input.meta;
  if (!isRecord(meta)) {
    issues.push({ path: '$.meta', severity: 'error', code: 'meta.id.invalid', message: '缺少 meta 元信息。' });
  } else {
    if (!isNonEmptyString(meta.id)) {
      issues.push({ path: '$.meta.id', severity: 'error', code: 'meta.id.invalid', message: 'meta.id 必须是非空字符串。' });
    }
    if (!isNonEmptyString(meta.name)) {
      issues.push({ path: '$.meta.name', severity: 'error', code: 'meta.name.invalid', message: 'meta.name 必须是非空字符串。' });
    }
    if (!isIsoTime(meta.createdAt) || !isIsoTime(meta.updatedAt)) {
      issues.push({ path: '$.meta.createdAt/updatedAt', severity: 'error', code: 'meta.time.invalid', message: 'meta.createdAt/updatedAt 必须是合法 ISO 8601 时间。' });
    }
  }

  /* pages */
  if (!Array.isArray(input.pages) || input.pages.length === 0) {
    issues.push({ path: '$.pages', severity: 'error', code: 'pages.empty', message: '文档至少需要 1 个页面。' });
    return buildReport(issues);
  }

  input.pages.forEach((page, pageIdx) => {
    const base = `pages[${pageIdx}]`;
    if (!isRecord(page)) {
      issues.push({ path: base, severity: 'error', code: 'page.name.invalid', message: '页面必须是对象。' });
      return;
    }
    if (!isNonEmptyString(page.id)) {
      issues.push({ path: `${base}.id`, severity: 'error', code: 'node.id.invalid', message: '页面 id 必须是非空字符串。' });
    }
    if (!isNonEmptyString(page.name)) {
      issues.push({ path: `${base}.name`, severity: 'error', code: 'page.name.invalid', message: '页面 name 必须是非空字符串。' });
    }

    const nodes = Array.isArray(page.nodes) ? page.nodes : [];
    const edges = Array.isArray(page.edges) ? page.edges : [];

    /* 节点 */
    const nodeIds = new Set<string>();
    nodes.forEach((node, nodeIdx) => {
      const nb = `${base}.nodes[${nodeIdx}]`;
      if (!isRecord(node)) {
        issues.push({ path: nb, severity: 'error', code: 'node.id.invalid', message: '节点必须是对象。' });
        return;
      }
      if (!isNonEmptyString(node.id)) {
        issues.push({ path: `${nb}.id`, severity: 'error', code: 'node.id.invalid', message: '节点 id 必须是非空字符串。' });
      } else {
        if (nodeIds.has(node.id)) {
          issues.push({ path: `${nb}.id`, severity: 'error', code: 'node.id.duplicate', message: `节点 id "${node.id}" 在当前页面重复。` });
        }
        nodeIds.add(node.id);
      }
      if (typeof node.type !== 'string' || (!KNOWN_NODE_TYPES.has(node.type as NodeType) && !hasSymbolDef(node.type))) {
        issues.push({ path: `${nb}.type`, severity: 'warning', code: 'node.type.unknown', message: `节点类型 "${String(node.type)}" 未知，将以 rect 渲染。` });
      }
      if (!isFiniteNumber(node.x) || !isFiniteNumber(node.y)) {
        issues.push({ path: `${nb}.x/y`, severity: 'error', code: 'node.geometry.invalid', message: '节点坐标 x/y 必须是有限数值。' });
      }
      if (!isFiniteNumber(node.width) || node.width <= 0 || !isFiniteNumber(node.height) || node.height <= 0) {
        issues.push({ path: `${nb}.width/height`, severity: 'error', code: 'node.geometry.invalid', message: '节点宽高必须大于 0。' });
      }
      if (node.label !== undefined && typeof node.label !== 'string') {
        issues.push({ path: `${nb}.label`, severity: 'error', code: 'node.label.missing', message: '节点 label 必须是字符串。' });
      }
      if (node.style !== undefined && !isRecord(node.style)) {
        issues.push({ path: `${nb}.style`, severity: 'warning', code: 'node.geometry.invalid', message: '节点 style 必须是对象。' });
      }
    });

    /* 连线 */
    const edgeIds = new Set<string>();
    edges.forEach((edge, edgeIdx) => {
      const eb = `${base}.edges[${edgeIdx}]`;
      if (!isRecord(edge)) {
        issues.push({ path: eb, severity: 'error', code: 'edge.id.invalid', message: '连线必须是对象。' });
        return;
      }
      if (!isNonEmptyString(edge.id)) {
        issues.push({ path: `${eb}.id`, severity: 'error', code: 'edge.id.invalid', message: '连线 id 必须是非空字符串。' });
      } else {
        if (edgeIds.has(edge.id)) {
          issues.push({ path: `${eb}.id`, severity: 'error', code: 'edge.id.duplicate', message: `连线 id "${edge.id}" 在当前页面重复。` });
        }
        edgeIds.add(edge.id);
      }
      const fromOk = isNonEmptyString(edge.from) && nodeIds.has(edge.from);
      const toOk = isNonEmptyString(edge.to) && nodeIds.has(edge.to);
      if (!fromOk) {
        issues.push({ path: `${eb}.from`, severity: 'error', code: 'edge.endpoint.invalid', message: `连线源 "${String(edge.from)}" 未指向本页存在的节点。` });
      }
      if (!toOk) {
        issues.push({ path: `${eb}.to`, severity: 'error', code: 'edge.endpoint.invalid', message: `连线目标 "${String(edge.to)}" 未指向本页存在的节点。` });
      }
      if (fromOk && toOk && edge.from === edge.to) {
        issues.push({ path: eb, severity: 'warning', code: 'edge.endpoint.invalid', message: '连线为自环（from === to），请确认是否有意。' });
      }
      if (edge.style !== undefined && !isRecord(edge.style)) {
        issues.push({ path: `${eb}.style`, severity: 'warning', code: 'edge.endpoint.invalid', message: '连线 style 必须是对象。' });
      }
    });

    /* 分组 */
    if (Array.isArray(page.groups)) {
      (page.groups as unknown[]).forEach((group, groupIdx) => {
        const gb = `${base}.groups[${groupIdx}]`;
        if (!isRecord(group)) {
          issues.push({ path: gb, severity: 'warning', code: 'group.node.missing', message: '分组必须是对象。' });
          return;
        }
        const members = Array.isArray(group.nodes) ? group.nodes : [];
        for (const member of members) {
          if (typeof member !== 'string' || !nodeIds.has(member)) {
            issues.push({ path: `${gb}.nodes`, severity: 'warning', code: 'group.node.missing', message: `分组引用了不存在的节点 "${String(member)}"。` });
          }
        }
      });
    }

    /* 图层 */
    if (Array.isArray(page.layers)) {
      (page.layers as unknown[]).forEach((layer, layerIdx) => {
        const lb = `${base}.layers[${layerIdx}]`;
        if (!isRecord(layer)) {
          issues.push({ path: lb, severity: 'warning', code: 'layer.node.missing', message: '图层必须是对象。' });
          return;
        }
        const members = Array.isArray(layer.nodes) ? layer.nodes : [];
        for (const member of members) {
          if (typeof member !== 'string' || !nodeIds.has(member)) {
            issues.push({ path: `${lb}.nodes`, severity: 'warning', code: 'layer.node.missing', message: `图层引用了不存在的节点 "${String(member)}"。` });
          }
        }
      });
    }
  });

  return buildReport(issues);
}

function buildReport(issues: ValidationIssue[]): ValidationReport {
  return {
    issues,
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
    valid: issues.every((i) => i.severity !== 'error'),
  };
}

/* ── 便捷谓词（供桥接层使用） ─────────────────────────── */

/** 节点是否可安全放入视图（校验通过 + 几何合法） */
export function isNodeRoutable(node: Node): boolean {
  return (
    isNonEmptyString(node.id)
    && isFiniteNumber(node.x)
    && isFiniteNumber(node.y)
    && isFiniteNumber(node.width) && node.width > 0
    && isFiniteNumber(node.height) && node.height > 0
  );
}

/** 连线端点是否都存在（供桥接层过滤无效连线） */
export function isEdgeRoutable(edge: Edge, nodeIds: Set<string>): boolean {
  return nodeIds.has(edge.from) && nodeIds.has(edge.to);
}
