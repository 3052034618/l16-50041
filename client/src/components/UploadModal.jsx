import React, { useState, useRef } from 'react';
import Modal from './Modal.jsx';
import { uploadFile } from '../utils/upload';
import { formatFileSize, showToast, getFileIcon } from '../utils';

export default function UploadModal({ open, onClose, directoryId }) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadTasks, setUploadTasks] = useState([]);
  const fileInputRef = useRef(null);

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
    newTasks.forEach(task => processTask(task));
  };

  const processTask = async (task) => {
    const result = await uploadFile({
      file: task.file,
      directoryId,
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

  return (
    <Modal open={open} title="上传文件" onClose={onClose}>
      <div
        className={`upload-area ${isDragging ? 'dragging' : ''}`}
        style={{ padding: 30 }}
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
        <div className="upload-text">点击或拖拽文件到此处</div>
        <div className="upload-hint">支持分片上传 · MD5秒传 · 断点续传</div>
      </div>

      {uploadTasks.length > 0 && (
        <div className="upload-list">
          {uploadTasks.map(task => {
            const { icon } = getFileIcon(task.name);
            return (
              <div key={task.id} className="upload-item">
                <div className="upload-file-icon">{icon}</div>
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
    </Modal>
  );
}
