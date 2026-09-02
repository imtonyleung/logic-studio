import React, { useState, useRef } from 'react';
import { importFile, parseMermaidCode, parsePlantUmlCode } from '../utils/importer';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onImport: (graph: any, title: string) => Promise<void>;
}

type ImportStep = 'source' | 'file' | 'paste';
type PasteFormat = 'json' | 'mermaid' | 'plantuml';

export function ImportModal({ isOpen, onClose, onImport }: Props) {
  const [step, setStep] = useState<ImportStep>('source');
  const [source, setSource] = useState<'file' | 'url' | 'paste'>('file');
  const [url, setUrl] = useState('');
  const [pastedContent, setPastedContent] = useState('');
  const [pasteFormat, setPasteFormat] = useState<PasteFormat>('json');
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStep('source');
    setSource('file');
    setUrl('');
    setPastedContent('');
    setPasteFormat('json');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const graph = await importFile(file);
      await onImport(graph, graph.title || file.name.replace(/\.[^.]+$/, ''));
      handleClose();
    } catch (e) {
      alert('导入失败: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setLoading(false);
    }
  };

  const handleUrlImport = async () => {
    if (!url.trim()) return;
    setLoading(true);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('无法获取文件');
      const contentType = resp.headers.get('content-type') || '';
      const text = await resp.text();
      let graph;
      if (contentType.includes('json') || url.match(/\.(json|lsd)$/i)) {
        const json = JSON.parse(text);
        if (!json.nodes && !json.edges) throw new Error('不是有效的流程图格式');
        graph = json;
      } else if (contentType.includes('text') || url.match(/\.(mmd|mermaid)$/i)) {
        graph = parseMermaidCode(text);
      } else if (contentType.includes('text') || url.match(/\.(puml|plantuml)$/i)) {
        graph = parsePlantUmlCode(text);
      } else {
        // 尝试自动检测
        if (text.trim().startsWith('flowchart') || text.includes('graph ') || text.includes('sequenceDiagram')) {
          graph = parseMermaidCode(text);
        } else if (text.trim().startsWith('@startuml')) {
          graph = parsePlantUmlCode(text);
        } else {
          const json = JSON.parse(text);
          if (!json.nodes && !json.edges) throw new Error('无法识别的文件格式');
          graph = json;
        }
      }
      await onImport(graph, url.split('/').pop() || '导入文档');
      handleClose();
    } catch (e) {
      alert('导入失败: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setLoading(false);
    }
  };

  const handlePasteImport = async () => {
    if (!pastedContent.trim()) return;
    setLoading(true);
    try {
      let graph;
      if (pasteFormat === 'mermaid') {
        graph = parseMermaidCode(pastedContent);
      } else if (pasteFormat === 'plantuml') {
        graph = parsePlantUmlCode(pastedContent);
      } else {
        const json = JSON.parse(pastedContent);
        if (!json.nodes && !json.edges) throw new Error('不是有效的流程图格式');
        graph = json;
      }
      await onImport(graph, '粘贴导入');
      handleClose();
    } catch (e) {
      alert('导入失败: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={styles.overlay} onClick={handleClose}>
      <div style={{ ...styles.modal, flexDirection: 'column' as const }} onClick={(e) => e.stopPropagation()}>
        <div style={{ ...styles.header, flexDirection: 'row' as const }}>
          <h2 style={styles.title}>导入文档</h2>
          <button style={styles.closeBtn} onClick={handleClose}>✕</button>
        </div>

        {step === 'source' ? (
          <div style={{ ...styles.content, flexDirection: 'column' as const }}>
            <div style={{ ...styles.sourceGrid, flexDirection: 'row' as const }}>
              <button
                style={{ ...styles.sourceBtn, ...(source === 'file' ? styles.sourceBtnActive : {}) }}
                onClick={() => setSource('file')}
              >
                <span style={styles.sourceIcon}>📁</span>
                <span style={styles.sourceLabel}>本地文件</span>
                <span style={styles.sourceDesc}>支持 .lsd, .json, .vsdx</span>
              </button>
              <button
                style={{ ...styles.sourceBtn, ...(source === 'url' ? styles.sourceBtnActive : {}) }}
                onClick={() => setSource('url')}
              >
                <span style={styles.sourceIcon}>🔗</span>
                <span style={styles.sourceLabel}>URL 链接</span>
                <span style={styles.sourceDesc}>从网络地址导入</span>
              </button>
              <button
                style={{ ...styles.sourceBtn, ...(source === 'paste' ? styles.sourceBtnActive : {}) }}
                onClick={() => setSource('paste')}
              >
                <span style={styles.sourceIcon}>📋</span>
                <span style={styles.sourceLabel}>粘贴内容</span>
                <span style={styles.sourceDesc}>粘贴 JSON / Mermaid / PlantUML</span>
              </button>
            </div>

            <div style={{ ...styles.actions, flexDirection: 'row' as const }}>
              <button style={styles.btnCancel} onClick={handleClose}>取消</button>
              {source === 'file' && (
                <button
                  style={styles.btnImport}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  {loading ? '导入中...' : '选择文件'}
                </button>
              )}
              {source === 'url' && (
                <button
                  style={styles.btnImport}
                  onClick={handleUrlImport}
                  disabled={loading || !url.trim()}
                >
                  {loading ? '导入中...' : '导入'}
                </button>
              )}
              {source === 'paste' && (
                <button
                  style={styles.btnImport}
                  onClick={handlePasteImport}
                  disabled={loading || !pastedContent.trim()}
                >
                  {loading ? '导入中...' : '导入'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={styles.content}>
            {source === 'file' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.lsd,.vsdx,.mmd,.mermaid,.puml,.plantuml"
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                />
                <div style={styles.dropZone} onClick={() => fileInputRef.current?.click()}>
                  <span style={styles.dropIcon}>📁</span>
                  <p style={styles.dropText}>点击选择文件或拖拽到此处</p>
                  <p style={styles.dropHint}>支持 .lsd, .json, .vsdx, .mmd, .puml</p>
                </div>
              </>
            )}
            {source === 'url' && (
              <div style={styles.field}>
                <label style={styles.label}>文档 URL</label>
                <input
                  style={styles.input}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/document.json"
                  autoFocus
                />
              </div>
            )}
            {source === 'paste' && (
              <div style={styles.field}>
                <label style={styles.label}>内容格式</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  {(['json', 'mermaid', 'plantuml'] as PasteFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      style={{
                        ...styles.formatBtn,
                        ...(pasteFormat === fmt ? styles.formatBtnActive : {}),
                      }}
                      onClick={() => setPasteFormat(fmt)}
                    >
                      {fmt === 'json' ? 'JSON' : fmt === 'mermaid' ? 'Mermaid' : 'PlantUML'}
                    </button>
                  ))}
                </div>
                <label style={styles.label}>粘贴内容</label>
                <textarea
                  style={styles.textarea}
                  value={pastedContent}
                  onChange={(e) => setPastedContent(e.target.value)}
                  placeholder={
                    pasteFormat === 'mermaid'
                      ? 'flowchart TD\n  A[开始] --> B{判断}\n  B -->|是| C[处理]\n  B -->|否| D[结束]'
                      : pasteFormat === 'plantuml'
                      ? '@startuml\nstart\n:开始;\nif (判断) then (是)\n  :处理;\nelse (否)\n  :结束;\nendif\nenduml'
                      : '{"nodes": [...], "edges": [...]}'
                  }
                  autoFocus
                />
              </div>
            )}
            <div style={{ ...styles.actions, flexDirection: 'row' as const }}>
              <button style={styles.btnCancel} onClick={() => setStep('source')}>返回</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0, 0, 0, 0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
  },
  modal: {
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    width: '90%',
    maxWidth: 520,
    border: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column' as const,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  title: { margin: 0, color: 'var(--lsd-text)', fontSize: 18 },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--lsd-text-muted)',
    fontSize: 20,
    cursor: 'pointer',
    padding: '4px 8px',
  },
  content: { padding: 24, display: 'flex', flexDirection: 'column' as const, gap: 20 },
  sourceGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 },
  sourceBtn: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 8,
    padding: 20,
    background: 'var(--lsd-bg)',
    border: '2px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    cursor: 'pointer',
    transition: 'border-color 0.2s',
  },
  sourceBtnActive: { borderColor: 'var(--lsd-accent)' },
  sourceIcon: { fontSize: 32 },
  sourceLabel: { color: 'var(--lsd-text)', fontWeight: 500, fontSize: 14 },
  sourceDesc: { color: 'var(--lsd-text-muted)', fontSize: 11, textAlign: 'center' as const },
  dropZone: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 8,
    padding: 40,
    border: '2px dashed var(--lsd-border-strong)',
    borderRadius: 'var(--lsd-radius-sm)',
    cursor: 'pointer',
    transition: 'border-color 0.2s',
  },
  dropIcon: { fontSize: 48 },
  dropText: { color: 'var(--lsd-text)', fontSize: 16, margin: 0 },
  dropHint: { color: 'var(--lsd-text-muted)', fontSize: 12, margin: 0 },
  field: { display: 'flex', flexDirection: 'column' as const, gap: 6 },
  label: { color: 'var(--lsd-text-muted)', fontSize: 13 },
  input: {
    padding: '10px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)',
    color: 'var(--lsd-text)',
    fontSize: 14,
    outline: 'none',
  },
  textarea: {
    padding: '10px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)',
    color: 'var(--lsd-text)',
    fontSize: 13,
    outline: 'none',
    minHeight: 120,
    resize: 'vertical' as const,
    fontFamily: 'var(--lsd-font-mono)',
  },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  btnCancel: {
    padding: '10px 20px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'transparent',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
  },
  btnImport: {
    padding: '10px 20px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: 'none',
    background: 'var(--lsd-accent)',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer',
  },
  formatBtn: {
    padding: '6px 16px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
    fontSize: 13,
  },
  formatBtnActive: {
    borderColor: 'var(--lsd-accent)',
    color: 'var(--lsd-accent)',
    background: 'var(--lsd-accent-fill)',
  },
};
