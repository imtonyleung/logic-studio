/**
 * Batch Command Extensions · 批量操作命令扩展
 *
 * 新增：
 * - AlignCommand: 对齐（左/右/上/下/水平居中/垂直居中）
 * - FormatBrushCommand: 格式刷（将源节点的样式应用到目标节点）
 * - DistributeCommand: 等间距分布
 */
import type { Command } from './types';
import type { Node, Page } from '../model';

/* ── 工具函数 ─────────────────────────────────────────── */

function findNode(page: Page, id: string): Node | undefined {
  return page.nodes.find((n) => n.id === id);
}

function getSelectedNodes(page: Page, selectedNodeIds: Set<string>): Node[] {
  return page.nodes.filter((n) => selectedNodeIds.has(n.id));
}

/* ── 对齐命令 ─────────────────────────────────────────── */

export type AlignDirection = 'left' | 'right' | 'top' | 'bottom' | 'hcenter' | 'vcenter';

export interface AlignCommandOptions {
  direction: AlignDirection;
}

export class AlignCommand implements Command {
  readonly id = 'batch-align';
  readonly label: string;
  private previousNodes: Map<string, Pick<Node, 'x' | 'y'>> = new Map();

  constructor(
    private page: Page,
    private options: AlignCommandOptions,
    private selectedNodeIds: Set<string>,
    label = '批量对齐'
  ) {
    this.label = label;
    // 捕获旧值
    for (const node of this.page.nodes) {
      if (selectedNodeIds.has(node.id)) {
        this.previousNodes.set(node.id, { x: node.x, y: node.y });
      }
    }
  }

  execute(): boolean {
    const sorted = getSelectedNodes(this.page, this.selectedNodeIds)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (sorted.length < 2) return false;

    let refValue = 0;
    switch (this.options.direction) {
      case 'left':
        refValue = Math.min(...sorted.map((n) => n.x));
        break;
      case 'right':
        refValue = Math.max(...sorted.map((n) => n.x + n.width));
        break;
      case 'top':
        refValue = Math.min(...sorted.map((n) => n.y));
        break;
      case 'bottom':
        refValue = Math.max(...sorted.map((n) => n.y + n.height));
        break;
      case 'hcenter':
        refValue = sorted.reduce((sum, n) => sum + n.x + n.width / 2, 0) / sorted.length;
        break;
      case 'vcenter':
        refValue = sorted.reduce((sum, n) => sum + n.y + n.height / 2, 0) / sorted.length;
        break;
    }

    for (const node of this.page.nodes) {
      if (!this.selectedNodeIds.has(node.id)) continue;
      switch (this.options.direction) {
        case 'left':
          node.x = refValue;
          break;
        case 'right':
          node.x = refValue - node.width;
          break;
        case 'top':
          node.y = refValue;
          break;
        case 'bottom':
          node.y = refValue - node.height;
          break;
        case 'hcenter':
          node.x = refValue - node.width / 2;
          break;
        case 'vcenter':
          node.y = refValue - node.height / 2;
          break;
      }
    }
    return true;
  }

  undo(): boolean {
    for (const node of this.page.nodes) {
      const prev = this.previousNodes.get(node.id);
      if (prev) {
        node.x = prev.x;
        node.y = prev.y;
      }
    }
    return true;
  }
}

/* ── 格式刷命令 ────────────────────────────────────────── */

export interface FormatBrushCommandOptions {
  sourceNodeId: string;
  targetNodeIds: string[];
  copyStyle?: boolean;
  copySize?: boolean;
}

export class FormatBrushCommand implements Command {
  readonly id = 'batch-format-brush';
  readonly label: string;
  private previousStates: Map<string, { style?: any; width?: number; height?: number }> = new Map();

  constructor(
    private page: Page,
    private options: FormatBrushCommandOptions,
    private selectedNodeIds: Set<string>,
    label = '格式刷'
  ) {
    this.label = label;
    // 捕获旧值
    for (const nodeId of options.targetNodeIds) {
      const node = findNode(page, nodeId);
      if (node) {
        this.previousStates.set(nodeId, {
          style: { ...node.style },
          width: node.width,
          height: node.height,
        });
      }
    }
  }

  execute(): boolean {
    const sourceNode = findNode(this.page, this.options.sourceNodeId);
    if (!sourceNode) return false;

    for (const nodeId of this.options.targetNodeIds) {
      const node = findNode(this.page, nodeId);
      if (!node) continue;
      if (this.options.copyStyle !== false) {
        node.style = { ...sourceNode.style };
      }
      if (this.options.copySize) {
        node.width = sourceNode.width;
        node.height = sourceNode.height;
      }
    }
    return true;
  }

  undo(): boolean {
    for (const node of this.page.nodes) {
      const prev = this.previousStates.get(node.id);
      if (prev) {
        if (prev.style) node.style = prev.style;
        if (prev.width !== undefined) node.width = prev.width;
        if (prev.height !== undefined) node.height = prev.height;
      }
    }
    return true;
  }
}

/* ── 等间距分布命令 ───────────────────────────────────── */

export type DistributeDirection = 'horizontal' | 'vertical';
export type DistributeType = 'space' | 'center';

export interface DistributeCommandOptions {
  direction: DistributeDirection;
  distributeType: DistributeType;
}

export class DistributeCommand implements Command {
  readonly id = 'batch-distribute';
  readonly label: string;
  private previousNodes: Map<string, Pick<Node, 'x' | 'y'>> = new Map();

  constructor(
    private page: Page,
    private options: DistributeCommandOptions,
    private selectedNodeIds: Set<string>,
    label = '等间距分布'
  ) {
    this.label = label;
    // 捕获旧值
    for (const node of this.page.nodes) {
      if (selectedNodeIds.has(node.id)) {
        this.previousNodes.set(node.id, { x: node.x, y: node.y });
      }
    }
  }

  execute(): boolean {
    const sorted = getSelectedNodes(this.page, this.selectedNodeIds)
      .sort((a, b) =>
        this.options.direction === 'horizontal' ? a.x - b.x : a.y - b.y
      );
    if (sorted.length < 3) return false;

    const isH = this.options.direction === 'horizontal';
    const positions = sorted.map((n) => isH ? n.x + n.width / 2 : n.y + n.height / 2);
    const sizes = sorted.map((n) => isH ? n.width : n.height);

    const totalSpan = positions[positions.length - 1] - positions[0];
    const totalSize = sizes.reduce((s, v) => s + v, 0);
    const gap = (totalSpan - totalSize) / (sorted.length - 1);

    let anchor = positions[0];
    if (this.options.distributeType === 'center') {
      const centerX = sorted.reduce((s, n) => s + (isH ? n.x + n.width / 2 : n.y + n.height / 2), 0) / sorted.length;
      anchor = positions[0] + (centerX - positions[0]) * 2 - (positions[positions.length - 1] - positions[0]);
    }

    for (let i = 0; i < sorted.length; i++) {
      const node = sorted[i]!;
      if (isH) {
        node.x = anchor + i * (gap + sizes[i]!);
      } else {
        node.y = anchor + i * (gap + sizes[i]!);
      }
    }
    return true;
  }

  undo(): boolean {
    for (const node of this.page.nodes) {
      const prev = this.previousNodes.get(node.id);
      if (prev) {
        node.x = prev.x;
        node.y = prev.y;
      }
    }
    return true;
  }
}

/* ── 工厂函数 ─────────────────────────────────────────── */

export function createAlignCommand(
  page: Page,
  selectedNodeIds: Set<string>,
  options: AlignCommandOptions
): Command {
  return new AlignCommand(page, options, selectedNodeIds);
}

export function createFormatBrushCommand(
  page: Page,
  selectedNodeIds: Set<string>,
  options: FormatBrushCommandOptions
): Command {
  return new FormatBrushCommand(page, options, selectedNodeIds);
}

export function createDistributeCommand(
  page: Page,
  selectedNodeIds: Set<string>,
  options: DistributeCommandOptions
): Command {
  return new DistributeCommand(page, options, selectedNodeIds);
}
