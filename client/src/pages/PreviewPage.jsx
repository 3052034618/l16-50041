import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { filesAPI } from '../api';
import { formatFileSize, showToast, getFileIcon, isPreviewable, formatDate } from '../utils';

export default function PreviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    loadFile();
  }, [id]);

  const loadFile = async () => {
    setLoading(true);
    try {
      const f = await filesAPI.get(id);
      setFile(f);
      if (f.upload_status === 'completed' && isPreviewable(f.name)) {
        setPreviewUrl(filesAPI.preview(id));
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const renderPreview = () => {
    if (!file) return null;
    if (file.upload_status !== 'completed') {
      return <div className="no-preview"><p>文件尚未上传完成</p></div>;
    }

    const ext = file.name.split('.').pop().toLowerCase();
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'];
    const videoExts = ['mp4', 'webm', 'ogg'];
    const audioExts = ['mp3', 'wav', 'ogg'];
    const textExts = ['txt', 'md', 'json', 'log'];

    if (imageExts.includes(ext)) {
      return <img src={previewUrl} alt={file.name} />;
    }
    if (videoExts.includes(ext)) {
      return <video src={previewUrl} controls autoPlay />;
    }
    if (audioExts.includes(ext)) {
      return <audio src={previewUrl} controls autoPlay style={{ width: '100%' }} />;
    }
    if (ext === 'pdf') {
      return <iframe src={previewUrl} title={file.name} />;
    }
    if (textExts.includes(ext)) {
      return <iframe src={previewUrl} title={file.name} style={{ width: '100%', height: 600 }} />;
    }
    return (
      <div className="no-preview">
        <div style={{ fontSize: 64, marginBottom: 16 }}>{getFileIcon(file.name).icon}</div>
        <p style={{ marginBottom: 16 }}>该文件类型不支持在线预览</p>
        <button className="btn btn-primary" onClick={() => window.location.href = filesAPI.download(id)}>
          ⬇️ 下载文件
        </button>
      </div>
    );
  };

  if (loading) {
    return <div className="empty-state"><p>加载中...</p></div>;
  }

  if (!file) {
    return <div className="empty-state"><p>文件不存在</p></div>;
  }

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">文件预览</h2>
        <div className="btn-group">
          <button className="btn btn-secondary" onClick={() => navigate(-1)}>← 返回</button>
          <button className="btn btn-primary" onClick={() => window.location.href = filesAPI.download(id)}>
            ⬇️ 下载
          </button>
        </div>
      </div>

      <div className="preview-container">
        <div className="preview-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 32 }}>{getFileIcon(file.name).icon}</span>
            <div>
              <div style={{ fontSize: 16, fontWeight: 500 }}>{file.name}</div>
              <div style={{ fontSize: 13, color: '#666', marginTop: 2 }}>
                {file.sizeFormatted || formatFileSize(file.size)} · 上传于 {formatDate(file.created_at)}
              </div>
            </div>
          </div>
        </div>
        <div className="preview-content">
          {renderPreview()}
        </div>
      </div>
    </div>
  );
}
