/**
 * Delta · 版本对比工具（M6.2.2）
 *
 * 比较两个版本的 graphData（{ nodes, edges }），输出增删改三视图数据。
 */
export interface DeltaResult {
  /** 新增节点 */
  addedNodes: { id: string; label: string; type: string }[];
  /** 删除节点 */
  removedNodes: { id: string; label: string; type: string }[];
  /** 修改节点（属性变化） */
  modifiedNodes: { id: string; label: string; changes: { field: string; from: any; to: any }[] }[];
  /** 新增边 */
  addedEdges: { id: string; source: string; target: string; label?: string }[];
  /** 删除边 */
  removedEdges: { id: string; source: string; target: string; label?: string }[];
  /** 修改边 */
  modifiedEdges: { id: string; changes: { field: string; from: any; to: any }[] }[];
  /** 总变更数 */
  totalChanges: number;
}

export function computeDelta(oldData: any, newData: any): DeltaResult {
  const oldNodes = (oldData?.nodes ?? []).reduce((m: any, n: any) => { m[n.id] = n; return m; }, {});
  const newNodes = (newData?.nodes ?? []).reduce((m: any, n: any) => { m[n.id] = n; return m; }, {});
  const oldEdges = (oldData?.edges ?? []).reduce((m: any, e: any) => { m[e.id] = e; return m; }, {});
  const newEdges = (newData?.edges ?? []).reduce((m: any, e: any) => { m[e.id] = e; return m; }, {});

  const addedNodes: DeltaResult['addedNodes'] = [];
  const removedNodes: DeltaResult['removedNodes'] = [];
  const modifiedNodes: DeltaResult['modifiedNodes'] = [];
  const addedEdges: DeltaResult['addedEdges'] = [];
  const removedEdges: DeltaResult['removedEdges'] = [];
  const modifiedEdges: DeltaResult['modifiedEdges'] = [];

  // 节点
  for (const [id, n] of Object.entries(newNodes)) {
    if (!oldNodes[id]) {
      addedNodes.push({ id, label: (n as any).label ?? '', type: (n as any).type ?? '' });
    } else {
      const changes = diffFields(n as any, oldNodes[id] as any, ['label', 'type', 'x', 'y', 'width', 'height']);
      if (changes.length > 0) modifiedNodes.push({ id, label: (n as any).label ?? '', changes });
    }
  }
  for (const [id, n] of Object.entries(oldNodes)) {
    if (!newNodes[id]) {
      removedNodes.push({ id, label: (n as any).label ?? '', type: (n as any).type ?? '' });
    }
  }

  // 边
  for (const [id, e] of Object.entries(newEdges)) {
    if (!oldEdges[id]) {
      addedEdges.push({ id, source: (e as any).source, target: (e as any).target, label: (e as any).label });
    } else {
      const changes = diffFields(e as any, oldEdges[id] as any, ['label', 'source', 'target']);
      if (changes.length > 0) modifiedEdges.push({ id, changes });
    }
  }
  for (const [id, e] of Object.entries(oldEdges)) {
    if (!newEdges[id]) {
      removedEdges.push({ id, source: (e as any).source, target: (e as any).target, label: (e as any).label });
    }
  }

  const totalChanges = addedNodes.length + removedNodes.length + modifiedNodes.length +
    addedEdges.length + removedEdges.length + modifiedEdges.length;

  return { addedNodes, removedNodes, modifiedNodes, addedEdges, removedEdges, modifiedEdges, totalChanges };
}

function diffFields(a: any, b: any, fields: string[]): { field: string; from: any; to: any }[] {
  const changes: { field: string; from: any; to: any }[] = [];
  for (const f of fields) {
    const va = JSON.stringify(a[f]);
    const vb = JSON.stringify(b[f]);
    if (va !== vb) {
      changes.push({ field: f, from: b[f], to: a[f] });
    }
  }
  return changes;
}