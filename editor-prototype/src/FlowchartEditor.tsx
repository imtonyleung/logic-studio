import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import * as zrender from 'zrender';
import { pageToView } from './bridge/to-view';
import CanvasStage from './render/canvas/CanvasStage';
import { MenuBar } from './components/MenuBar';
import { Ruler } from './components/Ruler';
import { ReferenceLines } from './components/ReferenceLines';
import { CanvasGrid } from './components/CanvasGrid';
import { PropertyPanel } from './components/PropertyPanel';
import type { Page } from './model/types';
import type { ViewNode } from './bridge/to-view';

interface Props {
  graph: any;
  onChange: (graph: any) => void;
  readOnly?: boolean;
  /** 文档标题，用于导出文件名 */
  docTitle?: string;
}

export default function FlowchartEditor({ graph, onChange, readOnly = false, docTitle }: Props) {
  const [viewModel, setViewModel] = useState<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  /** zrender 实例，由 CanvasStage 通过 onZrReady 回调注入 */
  const [zr, setZr] = useState<zrender.ZRenderType | undefined>();
  /** 画布变换状态（来自 CanvasStage 回调） */
  const [zoom, setZoom] = useState(1);
  const [originX, setOriginX] = useState(0);
  const [originY, setOriginY] = useState(0);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const contentRef = useRef<HTMLDivElement>(null);
  /** 参考线状态 */
  const [horizontalRulers, setHorizontalRulers] = useState<number[]>([]);
  const [verticalRulers, setVerticalRulers] = useState<number[]>([]);
  /** 网格状态 */
  const [gridVisible, setGridVisible] = useState(true);
  const [gridSize, setGridSize] = useState(20);

  // 将 graphData 转换为视图模型
  useEffect(() => {
    if (!graph || !graph.pages || graph.pages.length === 0) {
      // 尝试直接使用 nodes/edges 格式
      setViewModel({
        nodes: (graph.nodes || []).map((n: any) => ({
          ...n,
          data: n.data || { label: n.label, style: n.style },
        })),
        edges: graph.edges || [],
      });
      return;
    }

    const page = graph.pages[0] as Page;
    const vm = pageToView(page);
    setViewModel(vm);
  }, [graph]);

  // 挂载后立即读取容器实际尺寸，避免初始 0 尺寸导致 Ruler/Grid 不渲染
  useLayoutEffect(() => {
    if (contentRef.current) {
      const { width, height } = contentRef.current.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setCanvasSize({ width, height });
      }
    }
  }, []);

  const handleSelect = useCallback((id: string | null) => {
    if (readOnly) return;
    setSelectedId(id);
  }, [readOnly]);

  const handleDoubleClick = useCallback(() => {
    if (readOnly) return;
    // 添加新节点的逻辑
  }, [readOnly]);

  // 从 CanvasStage 获取 zr 实例
  const handleZrReady = useCallback((instance: zrender.ZRenderType) => {
    setZr(instance);
  }, []);

  // 接住 CanvasStage 的变换和尺寸回调
  const handleZoomChange = useCallback((_zoom: number, _originX: number, _originY: number) => {
    setZoom(_zoom);
    setOriginX(_originX);
    setOriginY(_originY);
  }, []);

  const handlePanChange = useCallback((_originX: number, _originY: number) => {
    setOriginX(_originX);
    setOriginY(_originY);
  }, []);

  const handleSizeChange = useCallback((w: number, h: number) => {
    setCanvasSize({ width: w, height: h });
  }, []);

  // 创建参考线
  const handleDropRuler = useCallback((type: 'horizontal' | 'vertical', position: number) => {
    if (type === 'horizontal') {
      setHorizontalRulers(prev => [...prev, position]);
    } else {
      setVerticalRulers(prev => [...prev, position]);
    }
  }, []);

  // 删除参考线
  const handleRemoveRuler = useCallback((id: string) => {
    if (id.startsWith('hr-')) {
      const idx = parseInt(id.replace('hr-', ''), 10);
      setHorizontalRulers(prev => prev.filter((_, i) => i !== idx));
    } else if (id.startsWith('vr-')) {
      const idx = parseInt(id.replace('vr-', ''), 10);
      setVerticalRulers(prev => prev.filter((_, i) => i !== idx));
    }
  }, []);

  // 过滤已选中的节点
  const selectedNodes: ViewNode[] = viewModel.nodes.filter((n: any) => n.id === selectedId) as ViewNode[];

  // 命令处理（stub，后续接入命令引擎）
  const handleCommand = useCallback((cmd: any) => {
    if (cmd.type === 'DELETE') {
      const nodeId = cmd.nodeId;
      setViewModel(prev => ({
        nodes: prev.nodes.filter((n: any) => n.id !== nodeId),
        edges: prev.edges.filter((e: any) => e.source !== nodeId && e.target !== nodeId),
      }));
      if (selectedId === nodeId) setSelectedId(null);
      onChange?.({
        ...graph,
        pages: [{
          ...(graph.pages[0] || {}),
          nodes: viewModel.nodes.filter((n: any) => n.id !== nodeId),
          edges: viewModel.edges.filter((e: any) => e.source !== nodeId && e.target !== nodeId),
        }],
      });
    }
  }, [graph, onChange, selectedId, viewModel]);

  const handleUpdateNode = useCallback((id: string, updates: Partial<{ label: string; style: any }>) => {
    setViewModel(prev => ({
      ...prev,
      nodes: prev.nodes.map((n: any) => n.id === id ? { ...n, ...updates } : n),
    }));
    onChange?.({
      ...graph,
      pages: [{
        ...(graph.pages[0] || {}),
        nodes: viewModel.nodes.map((n: any) => n.id === id ? { ...n, ...updates } : n),
      }],
    });
  }, [graph, onChange, viewModel.nodes]);

  if (readOnly) {
    return (
      <div style={{ width: '100%', height: '100%', background: 'var(--lsd-bg)', position: 'relative' }}>
        <CanvasStage
          nodes={viewModel.nodes}
          edges={viewModel.edges}
          selectedId={null}
          onSelect={() => {}}
          onZrReady={handleZrReady}
          onZoomChange={handleZoomChange}
          onPanChange={handlePanChange}
          onSizeChange={handleSizeChange}
        />
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          padding: '12px 24px',
          background: 'rgba(239, 68, 68, 0.2)',
          border: '1px solid rgba(239, 68, 68, 0.4)',
          borderRadius: 8, color: '#fca5a5', fontSize: 14,
          pointerEvents: 'none',
        }}>
          🔒 只读模式
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--lsd-bg)' }}>
      <MenuBar
        docTitle={docTitle}
        onSave={() => {}}
        onSaving={false}
        onExport={() => {}}
        onUndo={() => {}}
        onRedo={() => {}}
        onBack={() => {}}
        zr={zr}
        nodes={viewModel.nodes}
        edges={viewModel.edges}
      />
      <div ref={contentRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* 标尺 */}
        <Ruler
          zoom={zoom}
          originX={originX}
          originY={originY}
          width={canvasSize.width}
          height={canvasSize.height}
          horizontalRulers={horizontalRulers}
          verticalRulers={verticalRulers}
          onDropRuler={handleDropRuler}
          onRemoveRuler={handleRemoveRuler}
        />
        {/* 参考线 */}
        <ReferenceLines
          horizontalRulers={horizontalRulers}
          verticalRulers={verticalRulers}
          originX={originX}
          originY={originY}
          zoom={zoom}
          containerWidth={canvasSize.width}
          containerHeight={canvasSize.height}
          onRemoveRuler={handleRemoveRuler}
        />
        {/* 网格 */}
        <CanvasGrid
          zoom={zoom}
          originX={originX}
          originY={originY}
          gridSize={gridSize}
          visible={gridVisible}
          width={canvasSize.width}
          height={canvasSize.height}
        />
        {/* 画布 */}
        <CanvasStage
          nodes={viewModel.nodes}
          edges={viewModel.edges}
          selectedId={selectedId}
          onSelect={handleSelect}
          onDoubleClick={handleDoubleClick}
          onZrReady={handleZrReady}
          onZoomChange={handleZoomChange}
          onPanChange={handlePanChange}
          onSizeChange={handleSizeChange}
        />
        {/* 属性面板 */}
        <PropertyPanel
          selectedNodes={selectedNodes}
          edges={viewModel.edges}
          graphData={{ nodes: viewModel.nodes, edges: viewModel.edges }}
          colorPresets={['#FFFFFF', '#FEE2E2', '#FEF2F2', '#ECFDF5', '#EFF6FF', '#F5F3FF', '#FFF7ED', '#F0F9FF', '#1E293B', '#334155', '#475569', '#64748B', '#3B82F6', '#10B981', '#F59E0B', '#EF4444']}
          onCommand={handleCommand}
          onClearSelection={() => setSelectedId(null)}
          onUpdateNode={handleUpdateNode}
        />
      </div>
    </div>
  );
}
