/**
 * Logic Studio - 主应用入口（React Router 版本）
 */

import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import DocumentListPage from './pages/DocumentListPage';
import DocumentEditorPage from './pages/DocumentEditorPage';
import ViewerPage from './pages/ViewerPage';
import DemoPage from './pages/DemoPage';

function AppRoutes() {
  const navigate = useNavigate();
  
  const handleOpen = (id: string) => {
    navigate(`/editor/${id}`);
  };

  return (
    <Routes>
      <Route path="/" element={<DocumentListPage onOpen={handleOpen} />} />
      <Route path="/editor/:docId" element={<DocumentEditorPage />} />
      <Route path="/viewer/:docId" element={<ViewerPage />} />
      <Route path="/demo" element={<DemoPage />} />
      <Route path="*" element={<DocumentListPage onOpen={handleOpen} />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
