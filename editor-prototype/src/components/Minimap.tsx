/**
 * Logic Studio - Minimap 雷达总览组件
 * 
 * 显示全图缩略图 + 当前视口指示器
 */

import React, { useEffect, useRef, useState } from 'react';
import * as zrender from 'zrender';
// zrender 6 ESM：显式注册 canvas painter（否则 init 时 painter 注册表为空报错）
import 'zrender/lib/canvas/canvas';
import type { ViewNode, ViewEdge } from '../bridge/to-view';
import { getCssVar } from '../utils/theme';

interface Props {
  nodes: ViewNode[];
  edges: ViewEdge[];
  viewport: { x: number; y: number; width: number; height: number; zoom: number };
  onViewportChange?: (vp: { x: number; y: number; zoom: number }) => void;
  highlightedNodes?: Set<string>;
  highlightedEdges?: Set<string>;
}

export function Minimap({
  nodes,
  edges,
  viewport,
  onViewportChange,
  highlightedNodes,
  highlightedEdges,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const zrRef = useRef<zrender.ZRenderType | null>(null);
  const [size, setSize] = useState({ width: 180, height: 120 });

  // 订阅主题变化 → 重绘 minimap
  const [themeTick, setThemeTick] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick(t => t + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // 计算全图边界
  const getBounds = () => {
    if (nodes.length === 0) return { x: 0, y: 0, width: 800, height: 600 };
    
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const node of nodes) {
      const { x, y } = node.position;
      const w = node.width || 120;
      const h = node.height || 60;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    }
    
    // 添加边界的 padding
    const padding = 50;
    return {
      x: minX - padding,
      y: minY - padding,
      width: (maxX - minX) + padding * 2,
      height: (maxY - minY) + padding * 2,
    };
  };

  // 渲染缩略图
  const renderMinimap = () => {
    const zr = zrRef.current;
    if (!zr || nodes.length === 0) return;

    const bounds = getBounds();
    const mapWidth = size.width;
    const mapHeight = size.height;

    // 读取主题实际色值（canvas 绘制无法直接用 var()）
    const colorEdge = getCssVar('--lsd-text-muted', '#8493a6');
    const colorNode = getCssVar('--lsd-panel-solid', '#131c2e');
    const colorNodeStroke = getCssVar('--lsd-border-strong', '#334b6e');
    const colorHighlight = getCssVar('--lsd-sem-cloud', '#d9b871');
    const colorViewport = getCssVar('--lsd-accent', '#5fb7c4');

    // 计算缩放比例
    const scaleX = mapWidth / bounds.width;
    const scaleY = mapHeight / bounds.height;
    const scale = Math.min(scaleX, scaleY) * 0.9; // 留一点边距

    zr.clear();

    // 渲染边
    for (const edge of edges) {
      // 简化：只画起点和终点的连线
      const sourceNode = nodes.find(n => n.id === edge.source);
      const targetNode = nodes.find(n => n.id === edge.target);
      if (!sourceNode || !targetNode) continue;

      const x1 = (sourceNode.position.x - bounds.x) * scale;
      const y1 = (sourceNode.position.y - bounds.y) * scale;
      const x2 = (targetNode.position.x - bounds.x) * scale;
      const y2 = (targetNode.position.y - bounds.y) * scale;

      const line = new zrender.Line({
        shape: { x1, y1, x2, y2 },
        style: {
          stroke: highlightedEdges?.has(edge.id) ? colorHighlight : colorEdge,
          lineWidth: 1,
          opacity: 0.6,
        },
      });
      zr.add(line);
    }

    // 渲染节点
    for (const node of nodes) {
      const x = (node.position.x - bounds.x) * scale;
      const y = (node.position.y - bounds.y) * scale;
      const w = (node.width || 120) * scale;
      const h = (node.height || 60) * scale;

      const rect = new zrender.Rect({
        shape: { x, y, width: w, height: h, r: 2 },
        style: {
          fill: highlightedNodes?.has(node.id) ? colorHighlight : colorNode,
          stroke: colorNodeStroke,
          lineWidth: 1,
        },
      });
      zr.add(rect);
    }

    // 渲染视口指示器
    const vpX = ((viewport.x - bounds.x) * scale) / viewport.zoom;
    const vpY = ((viewport.y - bounds.y) * scale) / viewport.zoom;
    const vpW = (viewport.width * scale) / viewport.zoom;
    const vpH = (viewport.height * scale) / viewport.zoom;

    const vpRect = new zrender.Rect({
      shape: { x: Math.max(0, vpX), y: Math.max(0, vpY), width: Math.min(mapWidth, vpW), height: Math.min(mapHeight, vpH) },
      style: {
        fill: `${colorViewport}1a`,
        stroke: colorViewport,
        lineWidth: 2,
      },
    });
    zr.add(vpRect);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const zr = zrender.init(container);
    zrRef.current = zr;

    // 监听 resize
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setSize({ width, height });
          zr.resize({ width, height });
          renderMinimap();
        }
      }
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      zr.dispose();
      zrRef.current = null;
    };
  }, []);

  useEffect(() => {
    renderMinimap();
  }, [nodes, edges, viewport, size, highlightedNodes, highlightedEdges, themeTick]);

  return (
    <div
      ref={containerRef}
      style={{
        width: size.width || 180,
        height: size.height || 120,
        background: 'var(--lsd-bg)',
        border: '1px solid var(--lsd-border)',
        borderRadius: 4,
        overflow: 'hidden',
      }}
      title="雷达总览"
      role="img"
      aria-label="流程图缩略图，显示当前视口位置"
    />
  );
}

export default Minimap;
