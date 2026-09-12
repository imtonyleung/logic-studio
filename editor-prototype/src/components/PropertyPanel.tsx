import { useMemo, useState, useCallback } from 'react';
import type { ViewNode, ViewEdge } from '../bridge/to-view';

interface Props {
  selectedNodes: ViewNode[];
  selectedEdges: ViewEdge[];
  edges: ViewEdge[];
  graphData: { nodes: ViewNode[]; edges: ViewEdge[] };
  colorPresets: string[];
  onCommand: (c: any) => void;
  onClearSelection: () => void;
  onUpdateNode?: (id: string, updates: Partial<{ label: string; style: any; data: any }>) => void;
  /** 右侧栏宽度（px），由父组件通过拖拽控制 */
  width?: number;
  /** 切换折叠状态 */
  onToggleCollapse?: () => void;
  /** 是否已折叠 */
  collapsed?: boolean;
}

const LINE_TYPE_LABELS: Record<string, string> = {
  orthogonal: '折线',
  straight: '直线',
  bezier: '贝塞尔',
};

const STROKE_STYLE_OPTIONS: Array<{ key: string; label: string; dashArray: string }> = [
  { key: 'solid', label: '实线', dashArray: '' },
  { key: 'dashed', label: '虚线', dashArray: '6,6' },
  { key: 'dotted', label: '点线', dashArray: '2,3' },
  { key: 'dashdot', label: '点划线', dashArray: '8,4,2,4' },
];

const ARROW_LABELS: Record<string, string> = {
  none: '无',
  classic: '开放',
  block: '实心',
  triangle: '三角',
  diamond: '菱形',
  circle: '圆形',
};

const PORT_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'auto', label: '自动吸附' },
  { key: 'top', label: '顶部' },
  { key: 'bottom', label: '底部' },
  { key: 'left', label: '左侧' },
  { key: 'right', label: '右侧' },
];

export function PropertyPanel({
  selectedNodes,
  selectedEdges,
  edges,
  graphData,
  colorPresets,
  onCommand,
  onClearSelection,
  onUpdateNode,
  width = 220,
  onToggleCollapse,
  collapsed = false,
}: Props) {
  const selectedNode = selectedNodes.length > 0 ? selectedNodes[0] : null;
  const selectedEdge = selectedEdges.length > 0 ? selectedEdges[0] : null;

  // ── 节点样式提取（支持 node.data.style 与 node.style 双重兜底，对齐 ViewModel 映射） ──
  const getNodeStyle = useCallback((node: ViewNode | null | undefined): Record<string, any> => {
    if (!node) return {};
    return ((node.data as any)?.style || (node as any)?.style || {}) as Record<string, any>;
  }, []);
  const firstNodeStyle = getNodeStyle(selectedNode);

  const updateNodesStyle = useCallback((stylePatch: Record<string, any>) => {
    selectedNodes.forEach(n => {
      const cur = getNodeStyle(n);
      onUpdateNode?.(n.id, { style: { ...cur, ...stylePatch } });
    });
  }, [selectedNodes, getNodeStyle, onUpdateNode]);

  // ── 业务信息（2.4.2 数据绑定）：读写 Node.data.business ────────────────
  const sourceData = (selectedNode?.data?.sourceData ?? {}) as Record<string, unknown>;
  const business = (sourceData.business ?? {}) as Record<string, unknown>;
  const bizOwner = (business.owner as string) ?? '';
  const bizDuration = (business.duration as string) ?? '';
  const bizCost = (business.cost as string) ?? '';
  const bizRemark = (business.remark as string) ?? '';
  const bizCustom = (business.custom ?? {}) as Record<string, string>;

  /** 更新单个业务字段（合并进 Node.data.business） */
  const updateBusiness = useCallback((patch: Record<string, unknown>) => {
    if (!selectedNode) return;
    onUpdateNode?.(selectedNode.id, {
      data: { ...sourceData, business: { ...business, ...patch } },
    });
  }, [selectedNode, sourceData, business, onUpdateNode]);

  /** 更新自定义键值对（整体替换 custom 对象） */
  const updateCustom = useCallback((custom: Record<string, string>) => {
    if (!selectedNode) return;
    onUpdateNode?.(selectedNode.id, {
      data: { ...sourceData, business: { ...business, custom } },
    });
  }, [selectedNode, sourceData, business, onUpdateNode]);

  // 连线属性更新：线型/箭头/颜色走 style 或顶层字段，统一走 UPDATE_EDGE 命令（可撤销）
  const handleUpdateEdge = useCallback((patch: any) => {
    if (!selectedEdge) return;
    onCommand({ type: 'UPDATE_EDGE', edgeId: selectedEdge.id, patch });
  }, [selectedEdge, onCommand]);

  const edgeData = (selectedEdge?.data ?? {}) as Record<string, unknown>;
  const edgeLineType: string = (edgeData.lsdLineType as string) || 'orthogonal';
  const edgeArrowhead: string = (edgeData.lsdArrowhead as string) || 'classic';
  const edgeAnimated = Boolean(edgeData.lsdAnimated);
  const edgeColor: string = (selectedEdge?.style?.stroke as string) || '#64748b';
  const edgeDashRaw: string = ((selectedEdge?.style as any)?.strokeDasharray as string) || '';
  let edgeStrokeStyle = 'solid';
  if (edgeDashRaw.includes('8') || edgeDashRaw.includes('6,2')) edgeStrokeStyle = 'dashdot';
  else if (edgeDashRaw.includes('2,3') || edgeDashRaw.includes('2,2')) edgeStrokeStyle = 'dotted';
  else if (edgeDashRaw) edgeStrokeStyle = 'dashed';

  const rawFrom = (edgeData.lsdFromPort as string) || (selectedEdge?.sourceHandle as string) || '';
  const rawTo = (edgeData.lsdToPort as string) || (selectedEdge?.targetHandle as string) || '';
  const edgeFromPort = rawFrom.replace(/^(source|target)-/, '') || 'auto';
  const edgeToPort = rawTo.replace(/^(source|target)-/, '') || 'auto';

  // 处理拖拽调整宽度
  const handleResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const minW = 180;
    const maxW = 360;

    const onMouseMove = (ev: MouseEvent) => {
      const delta = startX - ev.clientX;
      const newWidth = Math.min(maxW, Math.max(minW, startWidth + delta));
      window.dispatchEvent(new CustomEvent('lsd-right-panel-resize', { detail: newWidth }));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  if (collapsed) {
    return (
      <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 36, zIndex: 100 }}>
        <button
          onClick={onToggleCollapse}
          style={{
            position: 'absolute',
            left: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'var(--lsd-panel-solid)',
            border: '1px solid var(--lsd-border)',
            borderRadius: '4px 0 0 4px',
            padding: '8px 4px',
            cursor: 'pointer',
            color: 'var(--lsd-text-muted)',
            fontSize: 10,
          }}
          title="展开右侧栏"
        >
          ◂
        </button>
      </div>
    );
  }

  if (selectedNodes.length === 0 && selectedEdges.length === 0) {
    return (
      <div style={{
        width,
        minWidth: 180,
        maxWidth: 360,
        flexShrink: 0,
        background: 'var(--lsd-panel-solid)',
        borderLeft: '1px solid var(--lsd-border)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        fontFamily: 'var(--lsd-font-sans)',
      }}>
        {/* 折叠按钮 */}
        <button
          onClick={onToggleCollapse}
          style={{
            position: 'absolute',
            left: 0,
            top: 8,
            background: 'none',
            border: 'none',
            color: 'var(--lsd-text-muted)',
            cursor: 'pointer',
            fontSize: 12,
            padding: '4px 6px',
          }}
          title="收起右侧栏"
        >
          ◂
        </button>
        <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--lsd-text)' }}>属性面板</div>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--lsd-text-muted)', fontSize: 12 }}>
          点击节点或连线查看属性
        </div>
        {/* 拖拽手柄 */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: 4,
            cursor: 'col-resize',
          }}
          onMouseDown={handleResize}
        />
      </div>
    );
  }

  return (
    <div style={{
      width,
      minWidth: 180,
      maxWidth: 360,
      flexShrink: 0,
      background: 'var(--lsd-panel-solid)',
      borderLeft: '1px solid var(--lsd-border)',
      overflowY: 'auto',
      position: 'relative',
      fontFamily: 'var(--lsd-font-sans)',
    }}>
      {/* 折叠按钮 */}
      <button
        onClick={onToggleCollapse}
        style={{
          position: 'absolute',
          left: 0,
          top: 8,
          background: 'none',
          border: 'none',
          color: 'var(--lsd-text-muted)',
          cursor: 'pointer',
          fontSize: 12,
          padding: '4px 6px',
          zIndex: 10,
        }}
        title="收起右侧栏"
      >
        ◂
      </button>

      {/* 标题区 */}
      <div style={{ padding: '12px 14px 8px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--lsd-text)' }}>属性面板</div>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginTop: 2 }}>
          {selectedNodes.length > 0 ? `已选 ${selectedNodes.length} 个节点` : `已选 1 条连线`}
        </div>
      </div>

      {/* 单个节点属性（仅选中1个时显示详细） */}
      {selectedNodes.length === 1 && selectedNode && (
        <div>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
            <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>节点属性</div>
            <div style={{ fontSize: 10, color: 'var(--lsd-text-muted)', marginBottom: 4 }}>ID: {selectedNode.id}</div>
            {onUpdateNode && (
              <div style={{ marginBottom: 6 }}>
                <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>标签</label>
                <input
                  value={selectedNode.data.label}
                  onChange={e => onUpdateNode?.(selectedNode.id, { label: e.target.value })}
                  style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                />
              </div>
            )}

            {/* 结构化卡片（card）特有属性：徽章 + 产出标注 */}
            {selectedNode.type === 'card' && onUpdateNode && (
              <>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>分类徽章（Badge）</label>
                  <input
                    value={(selectedNode.data as any)?.badge?.text || (selectedNode.data as any)?.badge || ''}
                    placeholder="如: 服务 / 核心 / 输入"
                    onChange={e => onUpdateNode?.(selectedNode.id, { data: { ...selectedNode.data, badge: e.target.value } })}
                    style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                  />
                </div>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>产出标注（Output）</label>
                  <input
                    value={(selectedNode.data as any)?.outputSpec || ''}
                    placeholder="如: 交付物 / 产出规格"
                    onChange={e => onUpdateNode?.(selectedNode.id, { data: { ...selectedNode.data, outputSpec: e.target.value } })}
                    style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                  />
                </div>
              </>
            )}

            {/* 业务信息（2.4.2 数据绑定）：随节点保存/导出，不显示在画布上 */}
            <div style={{ marginTop: 8, borderTop: '1px dashed var(--lsd-border)', paddingTop: 8 }}>
              <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>业务信息</div>
              {([
                ['owner', '负责人', bizOwner],
                ['duration', '时长', bizDuration],
                ['cost', '成本', bizCost],
              ] as const).map(([key, label, value]) => (
                <div key={key} style={{ marginBottom: 5 }}>
                  <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>{label}</label>
                  <input
                    value={value}
                    placeholder={`填写${label}（可选）`}
                    onChange={e => updateBusiness({ [key]: e.target.value })}
                    style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                  />
                </div>
              ))}
              <div style={{ marginBottom: 5 }}>
                <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>备注</label>
                <textarea
                  value={bizRemark}
                  placeholder="任意备注（可选）"
                  rows={2}
                  onChange={e => updateBusiness({ remark: e.target.value })}
                  style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)', resize: 'vertical' }}
                />
              </div>

              {/* 自定义键值对 */}
              <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', margin: '8px 0 4px' }}>自定义字段</div>
              {Object.entries(bizCustom).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 4, marginBottom: 4, alignItems: 'center' }}>
                  <input
                    value={k}
                    onChange={e => {
                      const next: Record<string, string> = {};
                      Object.entries(bizCustom).forEach(([ok, ov]) => next[ok === k ? e.target.value : ok] = ov);
                      updateCustom(next);
                    }}
                    style={{ width: '38%', padding: '3px 5px', fontSize: 11, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                  />
                  <input
                    value={v}
                    onChange={e => updateCustom({ ...bizCustom, [k]: e.target.value })}
                    style={{ flex: 1, padding: '3px 5px', fontSize: 11, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
                  />
                  <button
                    onClick={() => {
                      const next = { ...bizCustom };
                      delete next[k];
                      updateCustom(next);
                    }}
                    style={{ padding: '2px 6px', fontSize: 11, border: '1px solid var(--lsd-border)', borderRadius: 3, background: 'var(--lsd-bg)', color: 'var(--lsd-text-muted)', cursor: 'pointer' }}
                    title="删除字段"
                  >✕</button>
                </div>
              ))}
              <button
                onClick={() => updateCustom({ ...bizCustom, [`字段${Object.keys(bizCustom).length + 1}`]: '' })}
                style={{ width: '100%', padding: '3px 0', fontSize: 11, border: '1px dashed var(--lsd-border-strong)', borderRadius: 4, background: 'transparent', color: 'var(--lsd-text-muted)', cursor: 'pointer' }}
              >+ 添加自定义字段</button>
            </div>
          </div>
        </div>
      )}

      {/* 单个连线属性（选中连线时显示） */}
      {selectedEdge && (
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>连线属性</div>
          <div style={{ fontSize: 10, color: 'var(--lsd-text-muted)', marginBottom: 6 }}>ID: {selectedEdge.id}</div>

          {/* 标签 */}
          <label style={{ fontSize: 11, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>标签</label>
          <input
            value={typeof selectedEdge.label === 'string' ? selectedEdge.label : ''}
            onChange={e => handleUpdateEdge({ label: e.target.value })}
            placeholder="连线标签（可选）"
            style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
          />

          {/* 线条形态（折线 / 直线 / 贝塞尔） */}
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, marginTop: 8, fontWeight: 600 }}>线条形态</div>
          <div style={{ display: 'flex', gap: 3 }}>
            {Object.entries(LINE_TYPE_LABELS).map(([key, label]) => (
              <button
                key={key}
                onClick={() => handleUpdateEdge({ lineType: key })}
                style={{
                  flex: 1, padding: '4px 0', fontSize: 11,
                  border: '1px solid var(--lsd-border-strong)', borderRadius: 4,
                  background: edgeLineType === key ? 'var(--lsd-accent)' : 'var(--lsd-bg)',
                  color: edgeLineType === key ? '#fff' : 'var(--lsd-text)',
                  cursor: 'pointer',
                }}
              >{label}</button>
            ))}
          </div>

          {/* 线型表达（实线 / 虚线 / 点线 / 点划线） */}
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, marginTop: 8, fontWeight: 600 }}>线型表达</div>
          <div style={{ display: 'flex', gap: 3 }}>
            {STROKE_STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                onClick={() => handleUpdateEdge({ style: { dashArray: opt.dashArray } })}
                style={{
                  flex: 1, padding: '4px 0', fontSize: 11,
                  border: '1px solid var(--lsd-border-strong)', borderRadius: 4,
                  background: edgeStrokeStyle === opt.key ? 'var(--lsd-accent)' : 'var(--lsd-bg)',
                  color: edgeStrokeStyle === opt.key ? '#fff' : 'var(--lsd-text)',
                  cursor: 'pointer',
                }}
              >{opt.label}</button>
            ))}
          </div>

          {/* 箭头 */}
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, marginTop: 8 }}>箭头</div>
          <select
            value={edgeArrowhead}
            onChange={e => handleUpdateEdge({ style: { arrowhead: e.target.value } })}
            style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
          >
            {Object.entries(ARROW_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>

          {/* 连接端点（自动吸附兜底 + 用户手动锁定） */}
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, marginTop: 8, fontWeight: 600 }}>连接端点</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 10, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>起点端口</span>
              <select
                value={edgeFromPort}
                onChange={e => {
                  const val = e.target.value;
                  handleUpdateEdge({
                    fromPort: val === 'auto' ? undefined : val,
                    sourceHandle: val === 'auto' ? undefined : val,
                  });
                }}
                style={{ width: '100%', padding: '4px 4px', fontSize: 11, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
              >
                {PORT_OPTIONS.map(opt => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: 10, color: 'var(--lsd-text-muted)', display: 'block', marginBottom: 2 }}>终点端口</span>
              <select
                value={edgeToPort}
                onChange={e => {
                  const val = e.target.value;
                  handleUpdateEdge({
                    toPort: val === 'auto' ? undefined : val,
                    targetHandle: val === 'auto' ? undefined : val,
                  });
                }}
                style={{ width: '100%', padding: '4px 4px', fontSize: 11, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
              >
                {PORT_OPTIONS.map(opt => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 颜色 */}
          <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, marginTop: 8 }}>颜色</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {colorPresets.map(c => (
              <div
                key={c}
                onClick={() => handleUpdateEdge({ style: { strokeColor: c } })}
                style={{ width: 20, height: 20, borderRadius: 4, background: c, cursor: 'pointer', border: '1px solid var(--lsd-border-strong)', boxSizing: 'border-box', outline: edgeColor.toLowerCase() === c.toLowerCase() ? '2px solid var(--lsd-accent)' : 'none' }}
                title={c}
              />
            ))}
            <input type="color" value={edgeColor} onChange={e => handleUpdateEdge({ style: { strokeColor: e.target.value } })} style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer' }} />
          </div>

          {/* 流动动画 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
            <input
              type="checkbox"
              checked={edgeAnimated}
              onChange={e => handleUpdateEdge({ animated: e.target.checked })}
              style={{ cursor: 'pointer' }}
            />
            <span style={{ fontSize: 11, color: 'var(--lsd-text-muted)' }}>流动动画</span>
          </div>

          {/* 删除连线 */}
          <button
            onClick={() => onCommand({ type: 'DELETE_EDGE', edgeId: selectedEdge.id })}
            style={{
              width: '100%', marginTop: 10, padding: '5px 0', fontSize: 12,
              background: 'var(--lsd-sem-security-fill)', color: 'var(--lsd-sem-security)',
              border: '1px solid var(--lsd-sem-security)', borderRadius: 4, cursor: 'pointer',
            }}
          >删除连线</button>
        </div>
      )}

      {/* 公共样式 - 填充色 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>填充色</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.map(c => (
            <div key={c}
              onClick={() => updateNodesStyle({ fillColor: c })}
              style={{ width: 20, height: 20, borderRadius: 4, background: c, cursor: 'pointer', border: '1px solid var(--lsd-border-strong)' }}
              title={c}
            />
          ))}
          {selectedNodes[0] && (
            <input type="color" value={firstNodeStyle.fillColor || '#FFFFFF'}
              onChange={e => updateNodesStyle({ fillColor: e.target.value })}
              style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer' }} />
          )}
        </div>
      </div>

      {/* 公共样式 - 边框色 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>边框色</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {colorPresets.map(c => (
            <div key={c}
              onClick={() => updateNodesStyle({ strokeColor: c })}
              style={{ width: 20, height: 20, borderRadius: 4, background: c, cursor: 'pointer', border: '1px solid var(--lsd-border-strong)' }}
              title={c}
            />
          ))}
          {selectedNodes[0] && (
            <input type="color" value={firstNodeStyle.strokeColor || '#3B82F6'}
              onChange={e => updateNodesStyle({ strokeColor: e.target.value })}
              style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer' }} />
          )}
        </div>
      </div>

      {/* 对齐方式（文字） */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>文字对齐</div>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['left', 'center', 'right'] as const).map(a => (
            <button key={a}
              onClick={() => updateNodesStyle({ textAlign: a })}
              style={{
                flex: 1, padding: '4px 0', fontSize: 11,
                border: '1px solid var(--lsd-border-strong)', borderRadius: 4,
                background: firstNodeStyle.textAlign === a ? 'var(--lsd-accent)' : 'var(--lsd-bg)',
                color: firstNodeStyle.textAlign === a ? '#fff' : 'var(--lsd-text)',
                cursor: 'pointer',
              }}>{a}</button>
          ))}
        </div>
      </div>

      {/* 字号 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 6, fontWeight: 600 }}>字号</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="range" min={8} max={32} value={firstNodeStyle.fontSize || 14}
            onChange={e => updateNodesStyle({ fontSize: Number(e.target.value) })}
            style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--lsd-text-muted)', minWidth: 24 }}>{firstNodeStyle.fontSize || 14}px</span>
        </div>
      </div>

      {/* 字重 */}
      <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <div style={{ fontSize: 11, color: 'var(--lsd-text-muted)', marginBottom: 4, fontWeight: 600 }}>字重</div>
        <select
          value={firstNodeStyle.fontWeight || 'normal'}
          onChange={e => updateNodesStyle({ fontWeight: e.target.value })}
          style={{ width: '100%', padding: '4px 6px', fontSize: 12, border: '1px solid var(--lsd-border-strong)', borderRadius: 4, background: 'var(--lsd-bg)', color: 'var(--lsd-text)' }}
        >
          <option value="normal">正常</option>
          <option value="bold">粗体</option>
          <option value="300">细体</option>
        </select>
      </div>

      {/* 删除按钮 */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid var(--lsd-border)', paddingLeft: 24 }}>
        <button onClick={() => selectedNodes.forEach(n => onCommand({ type: 'DELETE', nodeId: n.id }))} style={{
          width: '100%', padding: '6px 0', fontSize: 12,
          background: 'var(--lsd-sem-security-fill)', color: 'var(--lsd-sem-security)', border: '1px solid var(--lsd-sem-security)',
          borderRadius: 'var(--lsd-radius-sm)', cursor: 'pointer',
        }}>删除选中节点 ({selectedNodes.length})</button>
      </div>

      {/* 拖拽手柄 */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          cursor: 'col-resize',
        }}
        onMouseDown={handleResize}
      />
    </div>
  );
}
