import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { uploadFile } from '../utils/upload';
import { filesAPI, directoriesAPI, shareAPI } from '../api';
import { formatFileSize, showToast, getFileIcon, isPreviewable } from '../utils';
import Modal from '../components/Modal.jsx';

export default function UploadPage() {
  const location = useLocation();
  const [isDragging, setIsDragging] = useState(false);
  const [uploadTasks, setUploadTasks] = useState([]);
  const [tree, setTree] = useState([]);
  const [directoryId, setDirectoryId] = useState(null);
  const fileInputRef = useRef(null);

  const [showShareModal, setShowShareModal] = useState(false);
  const [shareFileId, setShareFileId] = useState(null);
  const [shareFile, setShareFile] = useState(null);
  const [expireOption, setExpireOption] = useState('7d');
  const [shareResult, setShareResult] = useState(null);

  useEffect(() => {
    filesAPI.tree().then(setTree).catch(() => {});
    if (location.state?.shareFileId) {
      const fid = location.state.shareFileId;
      setShareFileId(fid);
      filesAPI.get(fid).then(f => {
        setShareFile(f);
        setShowShareModal(true);
      }).catch(() => {});
    }
  }, [location.state]);

  const flattenTree = (nodes, depth = 0) => {
    let result = [{ id: '', name: '根目录', depth }];
    for (const node of nodes) {
      result.push({ id: node.id, name: node.name, depth: depth + 1 });
      if (node.children) {
        result = result.concat(flattenTree(node.children, depth + 1).slice(1));
      }
    }
    return result;
  };

  const allDirs = flattenTree(tree);

  const handleFiles = (fileList) => {
    const files = Array.from(fileList);
    const newTasks = files.map(file => ({
      id: Math.random().toString(36).slice(2),
      file,
      name: file.name,
      size: file.size,
      progress: 0,
      status: '等待中',
      result: null
    }));
    setUploadTasks(prev => [...prev, ...newTasks]);

    newTasks.forEach(task => {
      processTask(task);
    });
  };

  const processTask = async (task) => {
    const result = await uploadFile({
      file: task.file,
      directoryId: directoryId,
      onProgress: (p) => {
        setUploadTasks(prev => prev.map(t =>
          t.id === task.id ? { ...t, progress: p } : t
        ));
      },
      onStatus: (s) => {
        setUploadTasks(prev => prev.map(t =>
          t.id === task.id ? { ...t, status: s } : t
        ));
      }
    });

    setUploadTasks(prev => prev.map(t =>
      t.id === task.id ? { ...t, result, status: result.success ? (result.fast ? '秒传成功 ✓' : '上传完成 ✓') : `失败: ${result.error}` } : t
    ));

    if (result.success) {
      showToast(`${task.name} 上传成功`, 'success');
    } else {
      showToast(`${task.name} 上传失败: ${result.error}`, 'error');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleCreateShare = async () => {
    const expireMap = {
      '1d': 1,
      '7d': 7,
      '30d': 30,
      'forever': null
    };
    const expireAt = expireMap[expireOption]
      ? new Date(Date.now() + expireMap[expireOption] * 24 * 60 * 60 * 1000).toISOString()
      : null;

    try {
      const result = await shareAPI.create({ fileId: shareFileId, expireAt });
      setShareResult(result);
      showToast('分享链接生成成功', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCopyLink = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      showToast('链接已复制', 'success');
    });
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">文件上传 & 分享</h2>
      </div>

      <div className="toolbar">
        <div className="form-group" style={{ marginBottom: 0, minWidth: 200 }}>
          <label className="form-label" style={{ marginBottom: 4 }}>目标文件夹</label>
          <select className="form-input" value={directoryId === null ? '' : String(directoryId)} onChange={(e) => setDirectoryId(e.target.value === '' ? null : parseInt(e.target.value))}>
            {allDirs.map(d => (
              <option key={d.id === '' ? 'root' : d.id} value={d.id}>{'　'.repeat(d.depth)}📁 {d.name}</option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }} />
        <button className="btn btn-primary" onClick={() => setShowShareModal(true)}>
          🔗 创建分享链接
        </button>
      </div>

      <div
        className={`upload-area ${isDragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
        <div className="upload-icon">⬆️</div>
        <div className="upload-text">点击或拖拽文件到此处上传</div>
        <div className="upload-hint">支持大文件分片上传 · MD5秒传 · 断点续传</div>
      </div>

      {uploadTasks.length > 0 && (
        <div className="upload-list">
          {uploadTasks.map(task => {
            const { icon, type } = getFileIcon(task.name);
            return (
              <div key={task.id} className="upload-item">
                <div className={`upload-file-icon`}>{icon}</div>
                <div className="upload-info">
                  <div className="upload-name">{task.name} ({formatFileSize(task.size)})</div>
                  <div className="upload-progress-bar">
                    <div className="progress-fill" style={{ width: `${task.progress}%` }} />
                  </div>
                  <div className={`upload-status ${task.result?.success ? 'success' : task.result?.success === false ? 'error' : ''}`}>
                    {task.status} · {task.progress}%
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={showShareModal} title="创建分享链接" onClose={() => { setShowShareModal(false); setShareResult(null); setShareFile(null); }}>
        {shareFile ? (
          <>
            <div style={{ marginBottom: 16, padding: 12, background: '#f5f7fa', borderRadius: 8 }}>
              <div style={{ fontWeight: 500 }}>{shareFile.name}</div>
              <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>{formatFileSize(shareFile.size)}</div>
            </div>
            {!shareResult ? (
              <>
                <div className="form-group">
                  <label className="form-label">有效期</label>
                  <select className="form-input" value={expireOption} onChange={(e) => setExpireOption(e.target.value)}>
                    <option value="1d">1 天</option>
                    <option value="7d">7 天</option>
                    <option value="30d">30 天</option>
                    <option value="forever">永久有效</option>
                  </select>
                </div>
                <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn btn-secondary" onClick={() => setShowShareModal(false)}>取消</button>
                  <button className="btn btn-primary" onClick={handleCreateShare}>生成链接</button>
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label">分享链接</label>
                  <div className="share-link-box">
                    <input value={shareResult.fullUrl} readOnly />
                    <button className="btn btn-primary btn-sm" onClick={() => handleCopyLink(shareResult.fullUrl)}>复制</button>
                  </div>
                </div>
                {shareResult.expireAt && (
                  <div style={{ fontSize: 13, color: '#666', marginBottom: 16 }}>
                    过期时间: {new Date(shareResult.expireAt).toLocaleString()}
                  </div>
                )}
                <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn btn-secondary" onClick={() => setShareResult(null)}>重新生成</button>
                  <button className="btn btn-primary" onClick={() => { setShowShareModal(false); setShareResult(null); setShareFile(null); }}>完成</button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="form-group">
              <label className="form-label">选择文件</label>
              <select className="form-input" value={shareFileId || ''} onChange={(e) => setShareFileId(e.target.value ? parseInt(e.target.value) : null)}>
                <option value="">请选择要分享的文件</option>
                {(() => {
                  const list = [];
                  const collect = async () => {
                    try {
                      const result = await filesAPI.list(null);
                      return result.files.filter(f => f.upload_status === 'completed');
                    } catch { return []; }
                  };
                  return [];
                })()}
              </select>
              <FileSelector onSelect={(fid, file) => { setShareFileId(fid); setShareFile(file); }} />
            </div>
            {shareFileId && (
              <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setShowShareModal(false)}>取消</button>
                <button className="btn btn-primary" onClick={() => {
                  filesAPI.get(shareFileId).then(f => {
                    setShareFile(f);
                  });
                }}>下一步</button>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}

function FileSelector({ onSelect }) {
  const [files, setFiles] = useState([]);
  const [directories, setDirectories] = useState([]);
  const [currentDir, setCurrentDir] = useState(null);

  useEffect(() => {
    filesAPI.list(currentDir).then(r => {
      setFiles(r.files.filter(f => f.upload_status === 'completed'));
      setDirectories(r.directories);
    });
  }, [currentDir]);

  return (
    <div style={{ marginTop: 12, border: '1px solid #e8e8e8', borderRadius: 8, padding: 12, maxHeight: 300, overflowY: 'auto' }}>
      <div style={{ marginBottom: 8 }}>
        <button className="btn btn-secondary btn-sm" onClick={() => setCurrentDir(null)}>🏠 根目录</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {directories.map(d => (
          <button key={d.id} className="btn btn-secondary btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => setCurrentDir(d.id)}>
            📁 {d.name}
          </button>
        ))}
        {files.map(f => (
          <button key={f.id} className="btn btn-secondary btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => onSelect(f.id, f)}>
            {getFileIcon(f.name).icon} {f.name}
          </button>
        ))}
      </div>
    </div>
  );
}
