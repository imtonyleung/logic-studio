/**
 * Logic Studio - 文档编辑器页面
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import FlowchartEditor from '../FlowchartEditor';
import { MenuBar } from '../components/MenuBar';

interface Document {
  id: string;
  title: string;
  content: any;
  type: string;
}

export default function DocumentEditorPage() {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDoc() {
      if (!docId) return;
      
      try {
        const docStr = localStorage.getItem(`doc_${docId}`);
        if (docStr) {
          const docData = JSON.parse(docStr);
          setDoc(docData);
        }
      } catch (err) {
        console.error('加载文档失败:', err);
      } finally {
        setLoading(false);
      }
    }
    
    loadDoc();
  }, [docId]);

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

  return (
    <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--lsd-bg)' }}>
      <MenuBar
        docTitle={doc.title}
        onBack={() => navigate('/')}
        onSave={() => {}}
        onSaving={false}
        onExport={() => {}}
        onUndo={() => {}}
        onRedo={() => {}}
      />
      <FlowchartEditor
        graph={doc.content}
        onChange={(newContent) => {
          const updatedDoc = { ...doc, content: newContent, updatedAt: new Date().toISOString() };
          localStorage.setItem(`doc_${docId}`, JSON.stringify(updatedDoc));
          setDoc(updatedDoc);
        }}
        readOnly={false}
      />
    </div>
  );
}
