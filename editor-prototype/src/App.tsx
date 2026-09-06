/**
 * Logic Studio - 主应用入口（React Router 版本）
 */

import { BrowserRouter, Routes, Route, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/auth-context';
import DocumentListPage from './pages/DocumentListPage';
import DocumentEditorPage from './pages/DocumentEditorPage';
import Editor from './Editor';
import ViewerPage from './pages/ViewerPage';
import DemoPage from './pages/DemoPage';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';
import { InstallPrompt } from './components/InstallPrompt';

/** 受保护路由：登录恢复中显示加载，未登录跳登录页 */
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div style={{ padding: 40, color: 'var(--lsd-text-muted)' }}>加载中...</div>;
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

/** Editor 包装器：从路由提取参数，传递用户信息给 Editor 组件 */
function EditorWrapper() {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const { user, isLoading } = useAuth();

  if (!docId) return <Navigate to="/" replace />;
  if (isLoading) return <div style={{ padding: 40, color: 'var(--lsd-text-muted)' }}>加载中...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return <Editor documentId={docId} onBack={() => navigate('/')} userId={user.id} username={user.username} />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DocumentListPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/editor/:docId"
        element={
          <ProtectedRoute>
            <EditorWrapper />
          </ProtectedRoute>
        }
      />
      <Route
        path="/viewer/:docId"
        element={
          <ProtectedRoute>
            <ViewerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/demo"
        element={
          <ProtectedRoute>
            <DemoPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
