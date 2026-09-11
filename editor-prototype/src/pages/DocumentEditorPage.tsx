/**
 * Logic Studio - 文档编辑器页面
 *
 * M5 打通：加载/保存走真实后端 API（api.documents），
 * graphData 存 doc.content；onChange 实时更新内存，保存按钮落库。
 */

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import FlowchartEditor from '../FlowchartEditor';
import { api } from '../api';

interface Document {
  id: string;
  title: string;
  description?: string;
  content: any;
  type: string;
}

export default function DocumentEditorPage() {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  // 引用当前 doc，供保存按钮拿到最新内容
  const docRef = useRef<Document | null>(null);
  docRef.current = doc;

  useEffect(() => {
    async function loadDoc() {
      if (!docId) return;

      try {
        const serverDoc = await api.documents.get(docId);
        setDoc({
          id: serverDoc.id,
          title: serverDoc.title,
          description: serverDoc.description,
          // 后端 graphData 即画布内容；兼容旧 localStorage 格式
          content: serverDoc.graphData ?? {},
          type: serverDoc.type,
        });
      } catch (err) {
        console.error('加载文档失败，回退 localStorage:', err);
        try {
          const docStr = localStorage.getItem(`doc_${docId}`);
          if (docStr) {
            const docData = JSON.parse(docStr);
            setDoc(docData);
          }
        } catch (e) {
          console.error('localStorage 回退失败:', e);
        }
      } finally {
        setLoading(false);
      }
    }

    loadDoc();
  }, [docId]);

  /** 保存：把最新 content 作为 graphData 落库 */
  const handleSave = async () => {
    if (!doc || !docId) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      await api.documents.update(docId, { graphData: doc.content });
      setSaveMsg('已保存');
      setTimeout(() => setSaveMsg(null), 2000);
    } catch (err) {
      setSaveMsg('保存失败: ' + (err instanceof Error ? err.message : ''));
      console.error('保存失败', err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <span>加载中...</span>
      </div>
    );
  }

  if (!doc) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '16px' }}>
        <p>文档未找到</p>
        <button onClick={() => navigate('/')}>返回文档列表</button>
      </div>
    );
  }

  /** LSD 完整项目导出：doc.content 经 FlowchartEditor onChange 实时含全部页面 + story（B4） */
  const handleExportLsd = () => {
    const graph = doc.content;
    const pages =
      graph && Array.isArray(graph.pages) && graph.pages.length > 0
        ? graph.pages
        : graph
          ? [graph]
          : [];
    const payload: any = {
      schemaVersion: '1.0' as const,
      meta: {
        id: doc.id,
        name: doc.title,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages,
    };
    // B4：持久化演示故事（若有手动编排），导出后可在查看器直接回放
    if (graph && typeof graph === 'object' && graph.story) {
      payload.story = graph.story;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc.title || 'diagram').replace(/\s+/g, '_')}.lsd`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--lsd-bg)' }}>
      <FlowchartEditor
        graph={doc.content}
        docTitle={doc.title}
        onChange={(newContent) => {
          setDoc((prev) => (prev ? {
            ...prev,
            title: newContent?.meta?.name || prev.title,
            content: newContent,
          } : prev));
        }}
        readOnly={false}
        onSave={handleSave}
        saving={saving}
        saveMsg={saveMsg}
      />
    </div>
  );
}
