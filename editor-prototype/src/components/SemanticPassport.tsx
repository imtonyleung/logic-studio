/**
 * Logic Studio - 语义护照面板
 * 
 * 显示节点的"身份证"信息
 */

import React, { useState } from 'react';
import type { ViewNode, ViewEdge } from '../bridge/to-view';
import { getSemanticPassport, reachSet, buildAdjMap, shortestPath, allSimplePaths } from '../viewer/algo';

interface Props {
  node: ViewNode;
  nodes: ViewNode[];
  edges: ViewEdge[];
  onClose: () => void;
}

type Tab = 'info' | 'reach' | 'paths';

export function SemanticPassport({ node, nodes, edges, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('info');
  const [reachDir, setReachDir] = useState<'up' | 'down'>('down');
  const [pathFrom, setPathFrom] = useState('');
  const [pathTo, setPathTo] = useState('');

  const passport = getSemanticPassport(node, edges);
  const adj = buildAdjMap(nodes, edges);
  
  // 可达集
  const reachable = reachSet(node.id, reachDir, adj);
  
  // 路径计算
  const currentPath = pathFrom && pathTo && pathFrom !== pathTo
    ? shortestPath(pathFrom, pathTo, adj)
    : null;
  
  const allPaths = pathFrom && pathTo && pathFrom !== pathTo
    ? allSimplePaths(pathFrom, pathTo, 10, adj)
    : [];

  const handleNodeSelect = (id: string) => {
    if (id === node.id) return;
    if (activeTab === 'reach') {
      setPathTo(id);
    } else if (activeTab === 'paths') {
      if (!pathFrom) {
        setPathFrom(id);
      } else if (id !== pathFrom) {
        setPathTo(id);
      }
    }
  };

  return (
    <div className="ls-passport" role="complementary" aria-label="节点语义护照">
      <div className="ls-passport-header">
        <h3 className="ls-passport-title">{passport.label}</h3>
        <button className="ls-passport-close" onClick={onClose} aria-label="关闭">✕</button>
      </div>

      <div className="ls-passport-tabs">
        {(['info', 'reach', 'paths'] as Tab[]).map(tab => (
          <button
            key={tab}
            className={`ls-passport-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'info' ? '信息' : tab === 'reach' ? '可达' : '路径'}
          </button>
        ))}
      </div>

      <div className="ls-passport-content">
        {activeTab === 'info' && (
          <div className="ls-passport-info">
            <div className="ls-passport-field">
              <span className="ls-passport-label">节点ID</span>
              <code className="ls-passport-value">{passport.id}</code>
            </div>
            <div className="ls-passport-field">
              <span className="ls-passport-label">语义角色</span>
              <span className="ls-passport-value">{passport.role}</span>
            </div>
            <div className="ls-passport-field">
              <span className="ls-passport-label">节点类型</span>
              <span className="ls-passport-value">{passport.type}</span>
            </div>
            <div className="ls-passport-field">
              <span className="ls-passport-label">入度</span>
              <span className="ls-passport-value">{passport.inboundCount}</span>
            </div>
            <div className="ls-passport-field">
              <span className="ls-passport-label">出度</span>
              <span className="ls-passport-value">{passport.outboundCount}</span>
            </div>
            {passport.collapsed !== undefined && (
              <div className="ls-passport-field">
                <span className="ls-passport-label">折叠状态</span>
                <span className={`ls-passport-badge ${passport.collapsed ? 'collapsed' : 'expanded'}`}>
                  {passport.collapsed ? '已折叠' : '已展开'}
                </span>
              </div>
            )}
          </div>
        )}

        {activeTab === 'reach' && (
          <div className="ls-passport-reach">
            <div className="ls-passport-controls">
              <button
                className={`ls-reach-btn ${reachDir === 'up' ? 'active' : ''}`}
                onClick={() => setReachDir('up')}
              >
                上游
              </button>
              <button
                className={`ls-reach-btn ${reachDir === 'down' ? 'active' : ''}`}
                onClick={() => setReachDir('down')}
              >
                下游
              </button>
            </div>
            <div className="ls-reach-count">
              可达节点：<strong>{reachable.size}</strong> 个
            </div>
            <div className="ls-reach-list">
              {Array.from(reachable).slice(0, 20).map(id => {
                const n = nodes.find(n => n.id === id);
                return n ? (
                  <div
                    key={id}
                    className={`ls-reach-item ${id === node.id ? 'current' : ''}`}
                    onClick={() => handleNodeSelect(id)}
                  >
                    {n.data?.label || id}
                  </div>
                ) : null;
              })}
              {reachable.size > 20 && (
                <div className="ls-reach-more">... 还有 {reachable.size - 20} 个节点</div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'paths' && (
          <div className="ls-passport-paths">
            <div className="ls-path-inputs">
              <select
                value={pathFrom}
                onChange={e => setPathFrom(e.target.value)}
                className="ls-path-select"
              >
                <option value="">起点...</option>
                {nodes.map(n => (
                  <option key={n.id} value={n.id}>{n.data?.label || n.id}</option>
                ))}
              </select>
              <span className="ls-path-arrow">→</span>
              <select
                value={pathTo}
                onChange={e => setPathTo(e.target.value)}
                className="ls-path-select"
              >
                <option value="">终点...</option>
                {nodes.map(n => (
                  <option key={n.id} value={n.id}>{n.data?.label || n.id}</option>
                ))}
              </select>
            </div>

            {currentPath && (
              <div className="ls-path-result">
                <div className="ls-path-label">最短路径：</div>
                <div className="ls-path-nodes">
                  {currentPath.nodes.map((id, i) => {
                    const n = nodes.find(n => n.id === id);
                    return (
                      <React.Fragment key={id}>
                        <span className="ls-path-node">{n?.data?.label || id}</span>
                        {i < currentPath.nodes.length - 1 && (
                          <span className="ls-path-edge">→</span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {allPaths.length > 0 && (
              <div className="ls-all-paths">
                <div className="ls-path-label">全部路径（{allPaths.length} 条）：</div>
                <div className="ls-path-list">
                  {allPaths.slice(0, 5).map((p, i) => (
                    <div key={i} className="ls-path-item">
                      {p.nodes.map((id, j) => {
                        const n = nodes.find(n => n.id === id);
                        return (
                          <React.Fragment key={id}>
                            <span className="ls-path-node-sm">{n?.data?.label || id}</span>
                            {j < p.nodes.length - 1 && <span className="ls-path-arrow-sm">→</span>}
                          </React.Fragment>
                        );
                      })}
                      <span className="ls-path-len">({p.nodes.length} 节点)</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SemanticPassport;
