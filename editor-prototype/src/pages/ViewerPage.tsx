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
import type { StoryChapter, DocumentStory } from '../model/types';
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
import { searchPanelCSS, semanticPassportCSS, viewerCSS } from '../viewer/styles';

// B4：查看器样式集中注入（styles.ts 导出的模板字符串原本未被任何入口消费，
// 这里在模块加载时一次性注入 <head>，保证故事面板/搜索/护照等 UI 有样式）。
if (typeof document !== 'undefined' && !document.getElementById('lsd-viewer-style')) {
  const styleEl = document.createElement('style');
  styleEl.id = 'lsd-viewer-style';
  styleEl.textContent = searchPanelCSS + '\n' + semanticPassportCSS + '\n' + viewerCSS;
  document.head.appendChild(styleEl);
}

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
  const [chapters, setChapters] = useState<StoryChapter[]>([]);
  // B4：故事手动编排状态
  const [persistedStory, setPersistedStory] = useState<DocumentStory | null>(null); // 文档中已保存的 story（.lsd 顶层）
  const [storyEditMode, setStoryEditMode] = useState(false); // 编排模式开关（仅非 embed 可用）
  const [storyEdited, setStoryEdited] = useState(false); // 是否已被手动编排（区别于自动草稿）
  const [storyDirty, setStoryDirty] = useState(false); // 有未保存的编排改动
  const [savingStory, setSavingStory] = useState(false);
  const [storySaveMsg, setStorySaveMsg] = useState<string | null>(null);
  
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

        // B4：读取持久化 story（随 .lsd 顶层字段保存），无则保持 null → 走自动草稿
        if (graphData && typeof graphData === 'object' && graphData.story) {
          const s = graphData.story as DocumentStory;
          setPersistedStory(s);
          if (Array.isArray(s.chapters) && s.chapters.length > 0) {
            setStoryEdited(s.edited === true || s.chapters.some(c => c.description != null));
          }
        } else {
          setPersistedStory(null);
          setStoryEdited(false);
        }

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

          // B4：localStorage 回退同样读取 content.story
          const g = docData.content ?? {};
          if (g && typeof g === 'object' && g.story) {
            const s = g.story as DocumentStory;
            setPersistedStory(s);
            if (Array.isArray(s.chapters) && s.chapters.length > 0) {
              setStoryEdited(s.edited === true || s.chapters.some(c => c.description != null));
            }
          } else {
            setPersistedStory(null);
            setStoryEdited(false);
          }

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

  // 切换视图模式（须先于快捷键 effect 声明，供其依赖引用）
  const handleViewMode = useCallback((mode: 'default' | 'reach' | 'route' | 'story') => {
    // 演示（story）不要求先选中节点
    if (mode === 'story') {
      setStoryOpen(true);
      return;
    }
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
    }
  }, [selectedId, viewModel]);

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
      
      // Escape - 关闭面板（编排模式优先退出，其次故事面板）
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (storyEditMode) setStoryEditMode(false);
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
  }, [searchOpen, passportNode, storyOpen, storyEditMode, viewModel.nodes, handleViewMode]);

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

  // 故事播放控制
  const handleStoryPlay = useCallback(() => {
    setStoryState(prev => ({ ...prev, isPlaying: !prev.isPlaying }));
  }, []);

  // ── B4 手动编排：节点显示名 helper ─────────────────────────
  const nodeLabel = useCallback((id: string): string => {
    const n = viewModel.nodes.find(node => node.id === id);
    return n?.data?.label || (n?.data as any)?.name || id;
  }, [viewModel.nodes]);

  // B4：把当前选中（含语义探索高亮）的节点作为新章节追加
  const addSelectionAsStep = useCallback(() => {
    // 收集要加入的节点：优先当前选中；否则取可达/路由高亮中的节点
    let ids: string[] = [];
    if (selectedId) ids.push(selectedId);
    const hl = [...highlightedNodes];
    for (const id of hl) if (!ids.includes(id)) ids.push(id);
    // 去掉泳道等容器型节点
    ids = ids.filter(id => {
      const n = viewModel.nodes.find(node => node.id === id);
      return n && n.type !== 'lane';
    });
    if (ids.length === 0) return;

    const title =
      ids.length === 1
        ? nodeLabel(ids[0])
        : `步骤 ${chapters.length + 1}（${ids.length} 节点）`;
    const chapter: StoryChapter = {
      id: `chap_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4).toString(36)}`,
      title,
      nodes: ids,
      description: '',
    };
    const next = [...chapters, chapter];
    setChapters(next);
    setStoryEdited(true);
    setStoryDirty(true);
    setStoryState(prev => ({ ...prev, currentChapter: next.length - 1, currentNodeIndex: 0 }));
  }, [selectedId, highlightedNodes, viewModel.nodes, chapters, nodeLabel]);

  // B4：更新章节标题
  const updateChapterTitle = useCallback((idx: number, title: string) => {
    setChapters(prev => prev.map((c, i) => (i === idx ? { ...c, title } : c)));
    setStoryEdited(true);
    setStoryDirty(true);
  }, []);

  // B4：更新章节旁白
  const updateChapterDesc = useCallback((idx: number, desc: string) => {
    setChapters(prev => prev.map((c, i) => (i === idx ? { ...c, description: desc } : c)));
    setStoryEdited(true);
    setStoryDirty(true);
  }, []);

  // B4：删除章节
  const removeChapter = useCallback((idx: number) => {
    setChapters(prev => prev.filter((_, i) => i !== idx));
    setStoryEdited(true);
    setStoryDirty(true);
    setStoryState(prev => ({
      ...prev,
      currentChapter: Math.min(prev.currentChapter, Math.max(0, chapters.length - 2)),
      currentNodeIndex: 0,
    }));
  }, [chapters.length]);

  // B4：把当前编排写入 doc.content.story 并经后端落库 / localStorage 兜底
  const persistStory = useCallback(async () => {
    if (!docId) return false;
    const story: DocumentStory = { chapters, edited: storyEdited };
    const updatedContent = { ...(doc?.content ?? {}), story };

    // 更新内存 doc，让后续“复制链接/分享”用的仍是新版本
    if (doc) setDoc({ ...doc, content: updatedContent });

    try {
      await api.documents.update(docId, { graphData: updatedContent });
      // 兜底写 localStorage，保证离线 / 演示环境一致
      try {
        const existing = JSON.parse(localStorage.getItem(`doc_${docId}`) || 'null');
        const merged = existing
          ? { ...existing, content: updatedContent }
          : { id: docId, title: doc?.title || '未命名', content: updatedContent };
        localStorage.setItem(`doc_${docId}`, JSON.stringify(merged));
      } catch (e) { /* localStorage 不可用时忽略 */ }
      setPersistedStory(story);
      setStoryDirty(false);
      setStorySaveMsg('演示故事已保存');
      setTimeout(() => setStorySaveMsg(null), 2000);
      return true;
    } catch (err) {
      console.error('保存演示故事失败', err);
      setStorySaveMsg('保存失败：' + (err instanceof Error ? err.message : '网络错误'));
      setTimeout(() => setStorySaveMsg(null), 3000);
      return false;
    }
  }, [docId, chapters, storyEdited, doc]);

  // B4：一键生成 → 恢复为自动草稿（丢弃手动编排）
  const regenerateStory = useCallback(() => {
    const auto = generateDefaultStory(viewModel.nodes, viewModel.edges);
    setChapters(auto);
    setStoryEdited(false);
    setStoryDirty(true); // 需保存后持久化“未编辑”标记
    setStoryState(getStoryState(auto));
  }, [viewModel.nodes, viewModel.edges]);

  // B4：丢弃未保存改动（回到 persistedStory）
  const discardStoryDraft = useCallback(() => {
    if (persistedStory && Array.isArray(persistedStory.chapters)) {
      setChapters(persistedStory.chapters);
      setStoryState(getStoryState(persistedStory.chapters));
    } else {
      const auto = generateDefaultStory(viewModel.nodes, viewModel.edges);
      setChapters(auto);
      setStoryState(getStoryState(auto));
    }
    setStoryEdited(persistedStory?.edited === true || false);
    setStoryDirty(false);
  }, [persistedStory, viewModel.nodes, viewModel.edges]);

  // B4：播放时自动高亮当前章节，便于讲解
  const highlightChapterNodes = useCallback((idx: number) => {
    const ch = chapters[idx];
    if (!ch) return;
    setHighlightedNodes(new Set(ch.nodes));
    setHighlightedEdges(new Set(
      viewModel.edges.filter(e => ch.nodes.includes(e.source) && ch.nodes.includes(e.target)).map(e => e.id)
    ));
  }, [chapters, viewModel.edges]);

  // B4：切换章节时同步高亮（编排模式下选中节点便于观察）
  const goToChapter = useCallback((idx: number) => {
    setStoryState(prev => ({ ...prev, currentChapter: idx, currentNodeIndex: 0 }));
    highlightChapterNodes(idx);
  }, [highlightChapterNodes]);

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
      // B4：优先用已保存的手动编排（story 随 .lsd 持久化），无则自动生成草稿
      if (persistedStory && Array.isArray(persistedStory.chapters) && persistedStory.chapters.length > 0) {
        // 过滤掉已不存在的节点（画布改版后的容错）
        const validIds = new Set(viewModel.nodes.map(n => n.id));
        const sanitized: StoryChapter[] = persistedStory.chapters
          .map(ch => ({ ...ch, nodes: ch.nodes.filter(id => validIds.has(id)) }))
          .filter(ch => ch.nodes.length > 0);
        if (sanitized.length > 0) {
          setChapters(sanitized);
          setStoryState(getStoryState(sanitized));
          return;
        }
      }
      // 回退：自动生成
      const storyChapters = generateDefaultStory(viewModel.nodes, viewModel.edges);
      setChapters(storyChapters);
      setStoryState(getStoryState(storyChapters));
    }
  }, [viewModel, persistedStory]);

  // B4：故事播放推进 —— 定时逐节点播放，驱动画布高亮与平移（分享回放可用）
  useEffect(() => {
    if (!storyState.isPlaying || !storyOpen) return;
    const timer = window.setInterval(() => {
      setStoryState(prev => {
        if (!prev.isPlaying) return prev;
        const ch = chapters[prev.currentChapter];
        if (!ch) return { ...prev, isPlaying: false };
        // 当前章内部推进
        if (prev.currentNodeIndex + 1 < ch.nodes.length) {
          return { ...prev, currentNodeIndex: prev.currentNodeIndex + 1 };
        }
        // 进入下一章
        if (prev.currentChapter + 1 < chapters.length) {
          return { ...prev, currentChapter: prev.currentChapter + 1, currentNodeIndex: 0 };
        }
        // 播放完毕
        return { ...prev, isPlaying: false, currentChapter: 0, currentNodeIndex: 0 };
      });
    }, storyState.speed);
    return () => window.clearInterval(timer);
  }, [storyState.isPlaying, storyState.speed, storyOpen, chapters]);

  // B4：章节/节点索引变化时同步画布高亮与聚焦（含播放态）
  useEffect(() => {
    if (!storyOpen || chapters.length === 0) return;
    const ch = chapters[storyState.currentChapter];
    if (!ch || ch.nodes.length === 0) return;
    setHighlightedNodes(new Set(ch.nodes));
    setHighlightedEdges(new Set(
      viewModel.edges.filter(e => ch.nodes.includes(e.source) && ch.nodes.includes(e.target)).map(e => e.id)
    ));
    // 聚焦当前播放/选中的节点（可安全忽略）
    const focusId = ch.nodes[Math.min(storyState.currentNodeIndex, ch.nodes.length - 1)];
    if (focusId) {
      canvasRef.current?.focusNode(focusId);
    }
  }, [storyOpen, storyState.currentChapter, storyState.currentNodeIndex, chapters, viewModel.edges]);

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
            <h3>
              演示故事
              {!storyEditMode && storyEdited && <span className="ls-story-tag">已编排</span>}
              {!storyEditMode && !storyEdited && <span className="ls-story-tag ls-story-tag-auto">自动</span>}
            </h3>
            <div className="ls-story-header-actions">
              {!isEmbed && !storyEditMode && (
                <button className="ls-story-edit-btn" onClick={() => setStoryEditMode(true)} title="手动编排章节与旁白">
                  ✏️ 编排
                </button>
              )}
              {!isEmbed && storyEditMode && (
                <>
                  <button
                    className={`ls-story-edit-btn ${storyDirty ? 'dirty' : ''}`}
                    onClick={persistStory}
                    disabled={savingStory || !storyDirty}
                    title="保存演示故事到文档（随 .lsd 持久化）"
                  >
                    {savingStory ? '保存中…' : '💾 保存'}
                  </button>
                  <button
                    className="ls-story-edit-btn"
                    onClick={() => { setStoryEditMode(false); discardStoryDraft(); }}
                    title="退出编排并丢弃未保存改动"
                  >
                    取消
                  </button>
                </>
              )}
              <button onClick={() => setStoryOpen(false)}>✕</button>
            </div>
          </div>

          {/* B4 编排工具条（仅非 embed） */}
          {storyEditMode && !isEmbed && (
            <div className="ls-story-toolbar">
              <div className="ls-story-toolbar-row">
                <button
                  className="ls-story-tool-btn primary"
                  onClick={addSelectionAsStep}
                  disabled={!selectedId && highlightedNodes.size === 0}
                  title="把当前选中/高亮节点追加为一个新章节（演示步骤）"
                >
                  ＋ 选区加为步骤
                </button>
                <button
                  className="ls-story-tool-btn"
                  onClick={regenerateStory}
                  title="丢弃手动编排，重新按流程拓扑自动生成草稿"
                >
                  ↺ 自动生成
                </button>
              </div>
              <div className="ls-story-toolbar-hint">
                提示：点击画布节点或使用 <kbd>1-3</kbd> 可达/路径高亮后，再“加为步骤”。
              </div>
            </div>
          )}

          {/* 保存状态提示 */}
          {storySaveMsg && <div className="ls-story-save-msg">{storySaveMsg}</div>}

          <div className="ls-story-content">
            {chapters.length === 0 && (
              <div className="ls-story-empty">暂无章节，点击“＋ 选区加为步骤”开始编排。</div>
            )}
            {chapters.map((chapter, idx) => (
              <div
                key={chapter.id}
                className={`ls-chapter ${idx === storyState.currentChapter ? 'active' : ''}`}
                onClick={() => goToChapter(idx)}
              >
                <div className="ls-chapter-head">
                  {storyEditMode && !isEmbed ? (
                    <input
                      className="ls-chapter-title-input"
                      value={chapter.title}
                      placeholder="章节标题"
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateChapterTitle(idx, e.target.value)}
                    />
                  ) : (
                    <div className="ls-chapter-title">{chapter.title || `步骤 ${idx + 1}`}</div>
                  )}
                  {storyEditMode && !isEmbed && (
                    <button
                      className="ls-chapter-del"
                      title="删除该章节"
                      onClick={(e) => { e.stopPropagation(); removeChapter(idx); }}
                    >
                      🗑
                    </button>
                  )}
                </div>
                {storyEditMode && !isEmbed ? (
                  <textarea
                    className="ls-chapter-desc-input"
                    value={chapter.description ?? ''}
                    placeholder="旁白文案：讲解这一步时说的内容…"
                    rows={2}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => updateChapterDesc(idx, e.target.value)}
                  />
                ) : (
                  chapter.description ? (
                    <div className="ls-chapter-desc">{chapter.description}</div>
                  ) : null
                )}
                <div className="ls-chapter-nodes">
                  {chapter.nodes.slice(0, 5).map((id: string) => (
                    <span key={id} className="ls-chapter-node">{nodeLabel(id)}</span>
                  ))}
                  {chapter.nodes.length > 5 && <span className="ls-chapter-node">+{chapter.nodes.length - 5}</span>}
                </div>
                {storyEditMode && !isEmbed && (
                  <div className="ls-chapter-count">{chapter.nodes.length} 个节点</div>
                )}
              </div>
            ))}
          </div>
          <div className="ls-story-controls">
            <button
              disabled={storyState.currentChapter <= 0}
              onClick={() => goToChapter(Math.max(0, storyState.currentChapter - 1))}
            >
              ← 上一章
            </button>
            <button onClick={handleStoryPlay} disabled={chapters.length === 0}>
              {storyState.isPlaying ? '⏸ 暂停' : '▶ 播放'}
            </button>
            <button
              disabled={storyState.currentChapter >= chapters.length - 1}
              onClick={() => goToChapter(Math.min(chapters.length - 1, storyState.currentChapter + 1))}
            >
              下一章 →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ViewerPage;
