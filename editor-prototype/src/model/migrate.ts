/**
 * lsd-model · 版本兼容与迁移入口
 *
 * 负责 schemaVersion 兼容性判定与旧格式文档的迁移路由。
 * 当前仅支持 v1.0；更高主版本提示升级，旧扁平格式自动迁移。
 */
import type { LsdDocument, Meta, Node, NodeType, Edge, EdgeStyle, NodeStyle } from './types';

/** 当前支持的最高 schema 版本 */
export const SUPPORTED_SCHEMA_VERSION = '1.0';

export interface VersionCheckResult {
  /** 是否可安全加载 */
  compatible: boolean;
  /** 需要的动作说明 */
  action: string;
  /** 原 schemaVersion 原始值 */
  rawVersion: unknown;
}

/**
 * 判定 schemaVersion 兼容性
 *
 * - 缺失/空：视为遗留数据，走迁移（compatible，action=migrate）
 * - 等于 1.0：完全兼容
 * - 1.x 大于 1.0（如 1.1/1.2）：可读，未来需迁移字段（warning 级）
 * - >= 2.0 或无法解析：不兼容，提示升级
 */
export function checkSchemaVersion(rawVersion: unknown): VersionCheckResult {
  if (rawVersion === undefined || rawVersion === null || rawVersion === '') {
    return {
      compatible: true,
      rawVersion,
      action: 'migrate',
    };
  }
  if (typeof rawVersion !== 'string') {
    return {
      compatible: false,
      rawVersion,
      action: 'schemaVersion 必须是字符串（如 "1.0"），当前无法识别，请使用新版软件重新保存。',
    };
  }

  const m = /^(\d+)\.(\d+)$/.exec(rawVersion.trim());
  if (!m) {
    return {
      compatible: false,
      rawVersion,
      action: `schemaVersion "${rawVersion}" 格式非法（期望如 "1.0"），请使用新版软件重新保存。`,
    };
  }

  const major = Number(m[1]);
  const minor = Number(m[2]);

  if (major === 1 && minor === 0) {
    return { compatible: true, rawVersion, action: 'none' };
  }
  if (major === 1) {
    return {
      compatible: true,
      rawVersion,
      action: `文档为 v${rawVersion}，高于当前支持 v1.0。可加载，但 v1.1+ 新增字段可能丢失，建议升级编辑器后再编辑。`,
    };
  }
  return {
    compatible: false,
    rawVersion,
    action: `文档为 v${rawVersion}，主版本高于当前支持的 v1.x。请升级编辑器后打开。`,
  };
}

/**
 * 解析遗留扁平格式（后端 graphData / 旧版导出：`{ schemaVersion, nodes, edges }`）
 * 为正式 LsdDocument（meta/pages 嵌套）。
 */
export function migrateLegacyFlat(
  raw: Record<string, unknown>,
  meta?: Partial<Meta>,
): LsdDocument {
  const nodes = Array.isArray(raw.nodes) ? (raw.nodes as Record<string, unknown>[]) : [];
  const edges = Array.isArray(raw.edges) ? (raw.edges as Record<string, unknown>[]) : [];

  const now = new Date().toISOString();
  const pageNodes: Node[] = nodes.map((n) => ({
    id: typeof n.id === 'string' ? n.id : `n_${crypto.randomUUID().slice(0, 8)}`,
    type: (n.type as NodeType) || 'rect',
    x: typeof n.x === 'number' ? n.x : 0,
    y: typeof n.y === 'number' ? n.y : 0,
    width: typeof n.width === 'number' && n.width > 0 ? n.width : 120,
    height: typeof n.height === 'number' && n.height > 0 ? n.height : 60,
    label: typeof n.label === 'string' ? n.label : '',
    style: (n.style !== undefined ? n.style : {}) as NodeStyle,
    ...(n.data !== undefined ? { data: n.data as Record<string, unknown> } : {}),
  }));

  const pageEdges: Edge[] = edges.map((e) => ({
    id: typeof e.id === 'string' ? e.id : `e_${crypto.randomUUID().slice(0, 8)}`,
    from: String(e.from ?? ''),
    to: String(e.to ?? ''),
    ...(e.label !== undefined ? { label: String(e.label) } : {}),
    style: (e.style !== undefined ? e.style : {}) as EdgeStyle,
  }));

  const docName = typeof meta?.name === 'string' && meta.name
    ? meta.name
    : (typeof raw.name === 'string' && raw.name ? raw.name : '未命名文档');

  const doc: LsdDocument = {
    schemaVersion: '1.0',
    meta: {
      id: typeof meta?.id === 'string' && meta.id
        ? meta.id
        : `doc_${crypto.randomUUID().slice(0, 12)}`,
      name: docName,
      createdAt: meta?.createdAt ?? now,
      updatedAt: meta?.updatedAt ?? now,
      ...(meta?.author !== undefined ? { author: meta.author } : {}),
      ...(meta?.tags !== undefined ? { tags: meta.tags } : {}),
      ...(meta?.icon !== undefined ? { icon: meta.icon } : {}),
    },
    pages: [
      {
        id: 'page1',
        name: docName,
        nodes: pageNodes,
        edges: pageEdges,
      },
    ],
  };

  return doc;
}

/** 创建空文档（新建空白图场景） */
export function createEmptyDocument(meta?: Partial<Meta>): LsdDocument {
  const now = new Date().toISOString();
  const name = typeof meta?.name === 'string' && meta.name ? meta.name : '未命名文档';
  return {
    schemaVersion: '1.0',
    meta: {
      id: typeof meta?.id === 'string' && meta.id
        ? meta.id
        : `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      name,
      createdAt: meta?.createdAt ?? now,
      updatedAt: meta?.updatedAt ?? now,
      ...(meta?.author !== undefined ? { author: meta.author } : {}),
      ...(meta?.tags !== undefined ? { tags: meta.tags } : {}),
      ...(meta?.icon !== undefined ? { icon: meta.icon } : {}),
    },
    pages: [{ id: 'page1', name, nodes: [], edges: [] }],
  };
}

/**
 * 统一迁移入口：未知文档 → 校验 schemaVersion 并路由到对应迁移。
 * 返回迁移后的正式 LsdDocument。
 */
export function migrateDocument(raw: unknown, meta?: Partial<Meta>): LsdDocument {
  if (raw === null || typeof raw !== 'object') {
    throw new Error('无法解析文档：内容不是有效的 JSON 对象。');
  }
  const obj = raw as Record<string, unknown>;
  const check = checkSchemaVersion(obj.schemaVersion);

  if (obj.schemaVersion === undefined) {
    // 遗留扁平格式（无 meta/pages，只有 nodes/edges）
    if (Array.isArray(obj.nodes)) {
      return migrateLegacyFlat(obj, meta);
    }
    // 缺 schemaVersion 但有 pages → 视为 v1.0
    if (Array.isArray(obj.pages)) {
      return { ...(obj as unknown as LsdDocument), schemaVersion: '1.0' };
    }
    //空内容 → 空文档
    return createEmptyDocument(meta);
  }
  if (check.action === 'none' || check.action.startsWith('文档为 v1.')) {
    return obj as unknown as LsdDocument;
  }
  throw new Error(check.action);
}
