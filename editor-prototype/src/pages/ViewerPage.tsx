/**
 * Logic Studio - Viewer 查看器页面
 * 
 * 整合 viewer PoC 的已有能力：
 * - 搜索（Ctrl+K）
 * - 语义探索（可达集、路径）
 * - 稳定链接深链
 * - 演示舞台
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import CanvasStage from '../render/canvas/CanvasStage';
import { pageToView } from '../bridge/to-view';
import type { Page } from '../model/types';
import type { ViewNode, ViewEdge } from '../bridge/to-view';
import { api } from '../api';
import Minimap from '../components/Minimap';
import SearchPanel from '../components/SearchPanel';
import SemanticPassport from '../components/SemanticPassport';
import {
  parseDeepLink,
  buildDeepLink,
  generateDefaultStory,
  getStoryState,
  buildAdjMap,
  reachSet,
  shortestPath,
  type DeepLinkParams,
  type StoryState,
} from '../viewer/algo';

interface Document {
  id: string;
  title: string;
  content: any;
  type: string;
}

export function ViewerPage() {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get('embed') === 'true';
  
  // 文档数据
  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 视图数据
  const [viewModel, setViewModel] = useState<{ nodes: ViewNode[]; edges: ViewEdge[] }>({
    nodes: [],
    edges: [],
  });
  
  // 交互状态
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ x: 0, y: 0, width: 800, height: 600, zoom: 1 });
  const [searchOpen, setSearchOpen] = useState(false);
  const [passportNode, setPassportNode] = useState<ViewNode | null>(null);
  const [highlightedNodes, setHighlightedNodes] = useState<Set<string>>(new Set());
  const [highlightedEdges, setHighlightedEdges] = useState<Set<string>>(new Set());
  
  // 故事播放
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyState, setStoryState] = useState<StoryState>(getStoryState([]));
  const [chapters, setChapters] = useState<any[]>([]);
  
  // 深链
  const [deepLink, setDeepLink] = useState<DeepLinkParams | null>(null);
  const canvasRef = useRef<{ focusNode: (nodeId: string) => void } | null>(null);

  // 加载文档
  useEffect(() => {
    async function loadDoc() {
      if (!docId) return;
      
      try {
        // 优先从后端加载（M5 打通）；失败回退 localStorage 模拟数据
        const serverDoc = await api.documents.get(docId);
        const graphData = serverDoc.graphData ?? {};
        setDoc({
          id: serverDoc.id,
          title: serverDoc.title,
          content: graphData,
          type: serverDoc.type,
        });

        // 转换为视图模型
        const page = (graphData.pages?.[0] || graphData || { id: 'default', nodes: [], edges: [], type: 'flowchart' }) as Page;
        const vm = pageToView(page);
        setViewModel(vm);
      } catch (err) {
        console.warn('后端加载失败，回退 localStorage:', err);
        const docStr = localStorage.getItem(`doc_${docId}`);
        if (docStr) {
          const docData = JSON.parse(docStr);
          setDoc(docData);

          // 转换为视图模型
          const page = docData.content?.pages?.[0] as Page || { id: 'default', nodes: [], edges: [], type: 'flowchart' };
          const vm = pageToView(page);
          setViewModel(vm);
        }
      } finally {
        setLoading(false);
      }
    }
    
    loadDoc();
  }, [docId]);

  // 解析深链
  useEffect(() => {
    const params = parseDeepLink(window.location.hash);
    setDeepLink(params);
    
    if (params.focus && viewModel.nodes.length > 0) {
      const node = viewModel.nodes.find(n => n.id === params.focus);
      if (node) {
        setSelectedId(node.id);
        setPassportNode(node);
      }
    }
    
    if (params.view) {
      setViewport(prev => ({ ...prev, ...params.view }));
    }
  }, [viewModel]);

  // 深链驱动：当 deepLink 或 viewModel 变化时，应用焦点/视图
  useEffect(() => {
    if (!deepLink || !viewModel.nodes.length) return;
    const adj = buildAdjMap(viewModel.nodes, viewModel.edges);

    if (deepLink.focus) {
      // 聚焦节点并平移到视口中心
      setTimeout(() => {
        canvasRef.current?.focusNode(deepLink.focus!);
        setSelectedId(deepLink.focus || null);
        const node = viewModel.nodes.find(n => n.id === deepLink.focus);
        if (node) setPassportNode(node);
      }, 100);
    } else if (deepLink.route) {
      // 路由路径：高亮最短路径上的节点和边
      const path = shortestPath(deepLink.route[0], deepLink.route[1], adj);
      if (path) {
        setHighlightedNodes(new Set(path.nodes));
        setHighlightedEdges(new Set(path.edges.map(e => e.id)));
      }
    } else if (deepLink.reach) {
      // 可达集：down（正向）或 up（反向）
      const reachable = reachSet(deepLink.reach.nodeId, deepLink.reach.dir, adj);
      setHighlightedNodes(reachable);
      const adjEdges = new Set<string>();
      viewModel.edges.forEach(e => {
        if (reachable.has(e.source) && reachable.has(e.target)) adjEdges.add(e.id);
      });
      setHighlightedEdges(adjEdges);
    } else if (deepLink.view) {
      // 应用视图位置
      setViewport(prev => ({ ...prev, ...deepLink.view }));
    }
  }, [deepLink, viewModel]);

  // 监听 hashchange 事件
  useEffect(() => {
    const handler = () => {
      const params = parseDeepLink(window.location.hash);
      setDeepLink(params);
    };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);

  // 快捷键
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl+K / Cmd+K - 打开搜索
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      
      // Escape - 关闭面板
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (passportNode) setPassportNode(null);
        else if (storyOpen) setStoryOpen(false);
        else setSelectedId(null);
      }
      
      // 数字键 1-4 - 切换视图模式
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '1') handleViewMode('default');
        if (e.key === '2') handleViewMode('reach');
        if (e.key === '3') handleViewMode('route');
        if (e.key === '4') handleViewMode('story');
      }
    };
    
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [searchOpen, passportNode, storyOpen, viewModel.nodes]);

  // 处理节点选择
  const handleSelect = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) {
      const node = viewModel.nodes.find(n => n.id === id);
      if (node) setPassportNode(node);
    } else {
      setPassportNode(null);
    }
  }, [viewModel.nodes]);

  // 切换视图模式
  const handleViewMode = useCallback((mode: 'default' | 'reach' | 'route' | 'story') => {
    if (!selectedId) return;

    const adj = buildAdjMap(viewModel.nodes, viewModel.edges);
    setHighlightedNodes(new Set());
    setHighlightedEdges(new Set());

    if (mode === 'reach') {
      // 可达集：down=能到达的节点，up=能到达该节点的节点
      const reachable = reachSet(selectedId, 'down', adj);
      setHighlightedNodes(reachable);
      const adjEdges = new Set<string>();
      viewModel.edges.forEach(e => {
        if (reachable.has(e.source) && reachable.has(e.target)) adjEdges.add(e.id);
      });
      setHighlightedEdges(adjEdges);
    } else if (mode === 'route') {
      // 路由追踪：反向可达集 + 正向可达集
      const forward = reachSet(selectedId, 'down', adj);
      const backward = reachSet(selectedId, 'up', adj);
      const combined = new Set([...forward, ...backward]);
      setHighlightedNodes(combined);
      const adjEdges = new Set<string>();
      viewModel.edges.forEach(e => {
        if (combined.has(e.source) && combined.has(e.target)) adjEdges.add(e.id);
      });
      setHighlightedEdges(adjEdges);
    } else if (mode === 'story') {
      setStoryOpen(true);
    }
  }, [selectedId, viewModel]);

  // 故事播放控制
  const handleStoryPlay = useCallback(() => {
    setStoryState(prev => ({ ...prev, isPlaying: !prev.isPlaying }));
  }, []);

  // 更新深链
  const updateDeepLink = useCallback((params: DeepLinkParams) => {
    const newHash = buildDeepLink(docId || '', params);
    window.history.replaceState(null, '', newHash);
    setDeepLink(params);
  }, [docId]);

  // 点击节点跳转
  const handleNodeClick = useCallback((nodeId: string) => {
    setSelectedId(nodeId);
    const node = viewModel.nodes.find(n => n.id === nodeId);
    if (node) setPassportNode(node);
    updateDeepLink({ focus: nodeId });
  }, [viewModel, updateDeepLink]);

  // 加载故事章节
  useEffect(() => {
    if (viewModel.nodes.length > 0) {
      const storyChapters = generateDefaultStory(viewModel.nodes, viewModel.edges);
      setChapters(storyChapters);
      setStoryState(getStoryState(storyChapters));
    }
  }, [viewModel]);

  if (loading) {
    return (
      <div className="ls-viewer-loading">
        <span>加载中...</span>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="ls-viewer-empty">
        <p>文档未找到</p>
        <button onClick={() => navigate('/')}>返回文档列表</button>
      </div>
    );
  }

  return (
    <div className="ls-viewer" data-embed={isEmbed}>
      {/* 顶部导航栏 */}
      {!isEmbed && (
        <header className="ls-viewer-header">
          <button className="ls-back-btn" onClick={() => navigate('/')}>
            ← 返回
          </button>
          <h1 className="ls-doc-title">{doc.title}</h1>
          <div className="ls-viewer-actions">
            <button
              className={`ls-action-btn ${storyOpen ? 'active' : ''}`}
              onClick={() => setStoryOpen(!storyOpen)}
              title="演示模式（按 4）"
            >
              ▶ 演示
            </button>
            <button
              className="ls-action-btn"
              onClick={() => setSearchOpen(true)}
              title="搜索节点（Ctrl+K）"
            >
              🔍 搜索
            </button>
            <button
              className="ls-action-btn"
              onClick={() => {
                const url = window.location.origin + window.location.pathname + buildDeepLink(docId!, { focus: selectedId || undefined });
                navigator.clipboard.writeText(url);
              }}
              title="复制稳定链接"
            >
              🔗 分享
            </button>
          </div>
        </header>
      )}

      {/* 主内容区 */}
      <main className="ls-viewer-main">
        {/* 画布 */}
        <div className="ls-canvas-container">
          <CanvasStage
            ref={canvasRef}
            nodes={viewModel.nodes}
            edges={viewModel.edges}
            selectedId={selectedId}
            onSelect={handleSelect}
          />
          
          {/* 快捷键提示 */}
          {!isEmbed && (
            <div className="ls-shortcut-hint">
              <kbd>Ctrl+K</kbd> 搜索 · <kbd>Esc</kbd> 取消 · <kbd>1-4</kbd> 视图模式
            </div>
          )}
        </div>

        {/* 雷达总览 */}
        {!isEmbed && (
          <aside className="ls-minimap">
            <Minimap
              nodes={viewModel.nodes}
              edges={viewModel.edges}
              viewport={viewport}
              highlightedNodes={highlightedNodes}
              highlightedEdges={highlightedEdges}
            />
          </aside>
        )}

        {/* 语义护照面板 */}
        {passportNode && (
          <div className="ls-passport-panel">
            <SemanticPassport
              node={passportNode}
              nodes={viewModel.nodes}
              edges={viewModel.edges}
              onClose={() => setPassportNode(null)}
            />
          </div>
        )}
      </main>

      {/* 搜索面板 */}
      {searchOpen && (
        <SearchPanel
          nodes={viewModel.nodes}
          onClose={() => setSearchOpen(false)}
          onSelect={handleNodeClick}
        />
      )}

      {/* 故事播放面板 */}
      {storyOpen && (
        <div className="ls-story-panel">
          <div className="ls-story-header">
            <h3>演示故事</h3>
            <button onClick={() => setStoryOpen(false)}>✕</button>
          </div>
          <div className="ls-story-content">
            {chapters.map((chapter, idx) => (
              <div
                key={chapter.id}
                className={`ls-chapter ${idx === storyState.currentChapter ? 'active' : ''}`}
                onClick={() => {
                  setStoryState(prev => ({ ...prev, currentChapter: idx, currentNodeIndex: 0 }));
                }}
              >
                <div className="ls-chapter-title">{chapter.title}</div>
                <div className="ls-chapter-desc">{chapter.description}</div>
                <div className="ls-chapter-nodes">
                  {chapter.nodes.slice(0, 5).map((id: string) => {
                    const n = viewModel.nodes.find(node => node.id === id);
                    return n ? (
                      <span key={id} className="ls-chapter-node">{n.data?.label || id}</span>
                    ) : null;
                  })}
                  {chapter.nodes.length > 5 && <span>...+</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="ls-story-controls">
            <button onClick={() => setStoryState(prev => ({ ...prev, currentChapter: Math.max(0, prev.currentChapter - 1) }))}>
              ← 上一章
            </button>
            <button onClick={handleStoryPlay}>
              {storyState.isPlaying ? '⏸ 暂停' : '▶ 播放'}
            </button>
            <button onClick={() => setStoryState(prev => ({ ...prev, currentChapter: Math.min(chapters.length - 1, prev.currentChapter + 1) }))}>
              下一章 →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ViewerPage;
