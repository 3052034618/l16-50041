import React from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import FileExplorer from './pages/FileExplorer.jsx';
import UploadPage from './pages/UploadPage.jsx';
import SharePage from './pages/SharePage.jsx';
import LogsPage from './pages/LogsPage.jsx';
import PreviewPage from './pages/PreviewPage.jsx';
import ShareViewPage from './pages/ShareViewPage.jsx';

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>☁️ 私有云存储</h1>
        <nav className="nav">
          <NavLink to="/" end>文件</NavLink>
          <NavLink to="/upload">上传</NavLink>
          <NavLink to="/shares">分享</NavLink>
          <NavLink to="/logs">日志</NavLink>
        </nav>
      </header>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<FileExplorer />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/shares" element={<SharePage />} />
          <Route path="/logs" element={<LogsPage />} />
          <Route path="/preview/:id" element={<PreviewPage />} />
          <Route path="/s/:token" element={<ShareViewPage />} />
        </Routes>
      </main>
    </div>
  );
}
