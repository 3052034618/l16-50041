import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { shareAPI } from '../api';
import { formatFileSize, formatDate, getFileIcon, showToast } from '../utils';

export default function ShareViewPage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadInfo();
  }, [token]);

  const loadInfo = async () => {
    setLoading(true);
    try {
      const data = await shareAPI.getInfo(token);
      setInfo(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    window.location.href = shareAPI.access(token);
  };

  const renderPreview = () => {
    if (!info || !info.valid) return null;
    const ext = info.file.name.split('.').pop().toLowerCase();
    const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'];
    const videoExts = ['mp4', 'webm', 'ogg'];

    if (imageExts.includes(ext)) {
      return (
        <div style={{ textAlign: 'center', margin: '20px 0' }}>
          <img src={shareAPI.access(token)} alt={info.file.name} style={{ maxWidth: '100%', maxHeight: 500, borderRadius: 8 }} />
        </div>
      );
    }
    if (videoExts.includes(ext)) {
      return (
        <div style={{ textAlign: 'center', margin: '20px 0' }}>
          <video src={shareAPI.access(token)} controls style={{ maxWidth: '100%', maxHeight: 500 }} />
        </div>
      );
    }
    return null;
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p>加载中...</p>
      </div>
    );
  }

  if (error || !info) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f7fa' }}>
        <div style={{ background: 'white', padding: 40, borderRadius: 12, textAlign: 'center', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
          <div style={{ fontSize: 64, marginBottom: 16 }}>⚠️</div>
          <h2 style={{ marginBottom: 8 }}>链接无效</h2>
          <p style={{ color: '#666' }}>{error || '该分享链接不存在或已被删除'}</p>
        </div>
      </div>
    );
  }

  if (!info.valid) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f7fa' }}>
        <div style={{ background: 'white', padding: 40, borderRadius: 12, textAlign: 'center', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', maxWidth: 400 }}>
          <div style={{ fontSize: 64, marginBottom: 16 }}>⏰</div>
          <h2 style={{ marginBottom: 8 }}>
            {info.expired ? '链接已过期' : '链接已失效'}
          </h2>
          <p style={{ color: '#666', marginBottom: 16 }}>
            {info.expired ? '该分享链接已超过有效期' : '该分享链接已达到最大下载次数'}
          </p>
          <div style={{ fontSize: 13, color: '#999' }}>
            文件: {info.file.name}
          </div>
        </div>
      </div>
    );
  }

  const { icon } = getFileIcon(info.file.name);

  return (
    <div style={{ minHeight: '100vh', background: '#f5f7fa', padding: 40 }}>
      <div style={{ maxWidth: 700, margin: '0 auto', background: 'white', borderRadius: 12, padding: 32, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
        <div style={{ textAlign: 'center', borderBottom: '1px solid #f0f0f0', paddingBottom: 24, marginBottom: 24 }}>
          <div style={{ fontSize: 72, marginBottom: 12 }}>{icon}</div>
          <h2 style={{ fontSize: 20, marginBottom: 8 }}>{info.file.name}</h2>
          <div style={{ color: '#666', fontSize: 14 }}>
            {formatFileSize(info.file.size)} · {formatDate(info.file.created_at)}
          </div>
        </div>

        {renderPreview()}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 20 }}>
          <button className="btn btn-primary" style={{ fontSize: 16, padding: '12px 32px' }} onClick={handleDownload}>
            ⬇️ 下载文件
          </button>
        </div>

        <div style={{ marginTop: 24, padding: 16, background: '#fafafa', borderRadius: 8, fontSize: 13, color: '#666' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span>已下载</span>
            <span>{info.downloadCount}{info.maxDownloads ? ` / ${info.maxDownloads} 次` : ' 次'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>有效期至</span>
            <span>{info.expireAt ? formatDate(info.expireAt) : '永久有效'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
