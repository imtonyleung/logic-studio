/**
 * lsd-code · 代码面板组件（M3-4）
 *
 * 基于 CodeMirror 6 的代码编辑面板，接入 M3-3 注册表实现 lsd ↔ 代码双向转换：
 *  - 左侧：画布（lsd 文档）
 *  - 右侧：代码编辑器（Mermaid / PlantUML 可切换）
 *  - 同步方向：画布 → 代码（初始与「从画布刷新」）；代码 → 画布（「应用到画布」）
 *  - 转换失败展示错误条，不破坏画布
 */
import React, { useEffect, useRef, useState } from 'react';
import { EditorView, keymap, highlightActiveLine, drawSelection } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { codeConverterRegistry, type CodeLanguageAdapter } from '../code/registry';
import { mermaidLanguage, plantUmlLanguage } from '../code/languages';
import type { LsdDocument } from '../model/types';

/** 与 codemirror 包 basicSetup 等价的扩展组合（用分包子手拼，避免多装 meta 包） */
const baseExtensions = [
  EditorView.lineWrapping,
  highlightActiveLine(),
  drawSelection(),
  history(),
  keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
  highlightSelectionMatches(),
  syntaxHighlighting(defaultHighlightStyle),
];

/** 布局模式 */
export type CodePanelLayout = 'below' | 'split';

interface Props {
  doc: LsdDocument;
  /** 应用代码转换结果到画布（由 FlowchartEditor 传入，内部转为 lsd 状态） */
  onApply?: (doc: LsdDocument) => void;
  /** 面板高度（px，below 模式） */
  height?: number;
  /** 布局：below（默认）下方展开 / split 左右分屏 */
  layout?: CodePanelLayout;
  /** 自动同步（默认 false）：编辑代码 800ms 后自动应用到画布；onApply 必须提供 */
  autoSync?: boolean;
  /** 代码同步回调（由画布驱动时调用，不经过 fromCode，供自动同步写入 CodePanel） */
  onSync?: (code: string) => void;
}

/** 用户正在编辑中（编辑器焦点 + 文档有变化） */
function isUserEditing(view: EditorView): boolean {
  return view.hasFocus && view.state.doc.length > 0;
}

const LANG_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'mermaid', label: 'Mermaid' },
  { id: 'plantuml', label: 'PlantUML' },
];

function languageFor(id: string) {
  return id === 'plantuml' ? plantUmlLanguage : mermaidLanguage;
}

export function CodePanel({ doc, onApply, height = 420, layout = 'below', autoSync = false, onSync }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [langId, setLangId] = useState<string>('mermaid');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [code, setCode] = useState<string>('');
  // 自动同步防抖（ref 类型：number | undefined）
  const syncTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const lastSyncedCodeRef = useRef(code);

  // 首次挂载 / langId 切换：生成当前语言的代码，直接写入编辑器（不经过 setCode 避免触发 code effect）
  useEffect(() => {
    try {
      const adapter = codeConverterRegistry.get(langId)!;
      const text = adapter.toCode(doc);
      setError(null);
      lastSyncedCodeRef.current = text;
      syncCode(text);
      if (onSync) onSync(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langId]);

  // 自动同步：当外部通过 onSync 更新 code 时，同步到编辑器
  // 注意：doc 变化时通过 [langId] effect 直接 syncCode()，不再走 setCode 路径
  useEffect(() => {
    const view = viewRef.current;
    if (!view || code === lastSyncedCodeRef.current) return;
    lastSyncedCodeRef.current = code;
    // 防抖：不立即同步，等用户停止编辑 800ms
    clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      const t = code;
      lastSyncedCodeRef.current = t;
      const adapter = codeConverterRegistry.get(langId)!;
      try {
        const result = adapter.fromCode(t);
        if (result.error) { setError(result.error); return; }
        if (result.document) onApply?.(result.document);
        setInfo('自动同步完成');
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    }, 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, langId]);

  // 挂载 CodeMirror 编辑器
  useEffect(() => {
    if (!containerRef.current) return;
    const view = new EditorView({
      doc: code,
      extensions: [
        ...baseExtensions,
        languageFor(langId),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) setCode(update.state.doc.toString());
        }),
      ],
      parent: containerRef.current,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // 仅挂载一次；后续内容通过 syncCode 更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 代码内容变化时同步到编辑器（不触发 docChanged 循环：用 setCode 直接派发）
  const syncCode = (text: string) => {
    const view = viewRef.current;
    if (!view) return;
    lastSyncedCodeRef.current = text;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: text },
    });
  };

  // 从画布刷新代码
  const handleRefresh = () => {
    try {
      const adapter = codeConverterRegistry.get(langId)!;
      const text = adapter.toCode(doc);
      syncCode(text);
      setCode(text);
      setError(null);
      setInfo('已从画布刷新');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // 代码应用到画布
  const handleApply = () => {
    try {
      const adapter = codeConverterRegistry.get(langId)!;
      const result = adapter.fromCode(code);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (!result.document) {
        setError('转换结果为空');
        return;
      }
      onApply?.(result.document);
      setError(null);
      setInfo('已应用到画布');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const switchLang = (id: string) => {
    setLangId(id);
    // 切换后从画布重新生成
    try {
      const adapter = codeConverterRegistry.get(id)!;
      const text = adapter.toCode(doc);
      syncCode(text);
      setCode(text);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const adapter: CodeLanguageAdapter | undefined = codeConverterRegistry.get(langId);

  return (
    <div style={styles.wrap as React.CSSProperties}>
      <div style={styles.toolbar as React.CSSProperties}>
        <div style={styles.langGroup as React.CSSProperties}>
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => switchLang(opt.id)}
              style={{
                ...styles.langBtn,
                ...(langId === opt.id ? styles.langBtnActive : {}),
              }}
            >
              {opt.label}
            </button>
          ))}
          <span style={styles.ext as React.CSSProperties}>
            扩展名：{adapter?.fileExtensions.join(' / ') ?? ''}
          </span>
        </div>
        <div style={styles.actions as React.CSSProperties}>
          <button onClick={handleRefresh} style={styles.actionBtn}>
            ⟲ 从画布刷新
          </button>
          <button onClick={handleApply} style={{ ...styles.actionBtn, ...styles.applyBtn }}>
            应用到画布 ▶
          </button>
        </div>
      </div>
      {error && <div style={styles.errorBar as React.CSSProperties}>⚠ {error}</div>}
      {info && !error && <div style={styles.infoBar as React.CSSProperties}>{info}</div>}
      <div ref={containerRef} style={{ height, overflow: 'auto', textAlign: 'left' }} />
    </div>
  );
}

const styles: Record<string, Record<string, string | number>> = {
  wrap: {
    border: '1px solid #e2e8f0',
    borderRadius: 8,
    background: '#ffffff',
    overflow: 'hidden',
    fontFamily: 'inherit',
  },
  toolbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '6px 10px',
    borderBottom: '1px solid #e2e8f0',
    background: '#f8fafc',
    gap: 8,
  },
  langGroup: { display: 'flex', alignItems: 'center', gap: 6 },
  langBtn: {
    padding: '3px 10px',
    borderRadius: 6,
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    cursor: 'pointer',
    fontSize: 12,
    color: '#334155',
  },
  langBtnActive: {
    background: '#3B82F6',
    color: '#ffffff',
    borderColor: '#3B82F6',
  },
  ext: { fontSize: 11, color: '#94a3b8', marginLeft: 6 },
  actions: { display: 'flex', gap: 6 },
  actionBtn: {
    padding: '3px 10px',
    borderRadius: 6,
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    cursor: 'pointer',
    fontSize: 12,
    color: '#334155',
  },
  applyBtn: {
    background: '#3B82F6',
    color: '#ffffff',
    borderColor: '#3B82F6',
  },
  errorBar: {
    padding: '6px 10px',
    background: '#fef2f2',
    color: '#dc2626',
    fontSize: 12,
    borderBottom: '1px solid #fecaca',
  },
  infoBar: {
    padding: '4px 10px',
    background: '#f0fdf4',
    color: '#16a34a',
    fontSize: 12,
    borderBottom: '1px solid #bbf7d0',
  },
};
