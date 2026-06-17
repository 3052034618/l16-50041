import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { filesAPI, directoriesAPI } from '../api';
import { getFileIcon, formatFileSize, formatDate, showToast } from '../utils';
import Modal from '../components/Modal.jsx';
import UploadModal from '../components/UploadModal.jsx';

export default function FileExplorer() {
  const navigate = useNavigate();
  const [currentDirId, setCurrentDirId] = useState(null);
  const [files, setFiles] = useState([]);
  const [directories, setDirectories] = useState([]);
  const [tree, setTree] = useState([]);
  const [path, setPath] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCreateDirModal, setShowCreateDirModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(null);
  const [showMoveModal, setShowMoveModal] = useState(null);
  const [newDirName, setNewDirName] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [moveTargetId, setMoveTargetId] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [listResult, treeResult, pathResult] = await Promise.all([
        filesAPI.list(currentDirId),
        filesAPI.tree(),
        currentDirId ? directoriesAPI.getPath(currentDirId) : Promise.resolve([])
      ]);
      setFiles(listResult.files);
      setDirectories(listResult.directories);
      setTree(treeResult);
      setPath(pathResult || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentDirId]);

  const handleCreateDir = async () => {
    if (!newDirName.trim()) {
      showToast('请输入文件夹名称', 'error');
      return;
    }
    try {
      await directoriesAPI.create({ name: newDirName.trim(), parentId: currentDirId });
      showToast('创建成功', 'success');
      setShowCreateDirModal(false);
      setNewDirName('');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (item, isDir) => {
    if (!confirm(`确定要删除"${item.name}"吗？`)) return;
    try {
      if (isDir) {
        await directoriesAPI.remove(item.id);
      } else {
        await filesAPI.remove(item.id);
      }
      showToast('删除成功', 'success');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRename = async () => {
    if (!renameValue.trim()) {
      showToast('请输入新名称', 'error');
      return;
    }
    try {
      if (showRenameModal.isDir) {
        await directoriesAPI.update(showRenameModal.id, { name: renameValue.trim() });
      } else {
        await filesAPI.update(showRenameModal.id, { name: renameValue.trim() });
      }
      showToast('重命名成功', 'success');
      setShowRenameModal(null);
      setRenameValue('');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleMove = async () => {
    try {
      const targetId = moveTargetId === '' ? null : parseInt(moveTargetId);
      if (showMoveModal.isDir) {
        await directoriesAPI.update(showMoveModal.id, { parentId: targetId });
      } else {
        await filesAPI.update(showMoveModal.id, { directoryId: targetId });
      }
      showToast('移动成功', 'success');
      setShowMoveModal(null);
      setMoveTargetId('');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const flattenTree = (nodes, depth = 0) => {
    let result = [];
    for (const node of nodes) {
      result.push({ ...node, depth });
      if (node.children && node.children.length > 0) {
        result = result.concat(flattenTree(node.children, depth + 1));
      }
    }
    return result;
  };

  const allDirs = flattenTree(tree);

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">文件管理</h2>
        <div className="btn-group">
          <button className="btn btn-secondary" onClick={() => setShowCreateDirModal(true)}>
            📁 新建文件夹
          </button>
          <button className="btn btn-primary" onClick={() => setShowUploadModal(true)}>
            ⬆️ 上传文件
          </button>
        </div>
      </div>

      <div className="breadcrumb">
        <span className="crumb" onClick={() => setCurrentDirId(null)}>🏠 根目录</span>
        {path.map((p, i) => (
          <React.Fragment key={p.id}>
            <span className="separator">/</span>
            <span className="crumb" onClick={() => setCurrentDirId(p.id)}>{p.name}</span>
          </React.Fragment>
        ))}
      </div>

      {loading ? (
        <div className="empty-state"><p>加载中...</p></div>
      ) : directories.length === 0 && files.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📭</div>
          <p>此文件夹为空，点击"上传文件"或"新建文件夹"开始</p>
        </div>
      ) : (
        <div className="file-grid">
          {directories.map(dir => (
            <div key={`dir-${dir.id}`} className="file-item" onDoubleClick={() => setCurrentDirId(dir.id)}>
              <div className="file-icon folder">📁</div>
              <div className="file-name">{dir.name}</div>
              <div className="file-size">{dir.fileCount || 0} 文件 · {dir.subDirCount || 0} 子目录</div>
              <div className="file-actions">
                <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setShowRenameModal({ id: dir.id, name: dir.name, isDir: true }); setRenameValue(dir.name); }}>
                  ✏️
                </button>
                <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setShowMoveModal({ id: dir.id, name: dir.name, isDir: true }); }}>
                  📤
                </button>
                <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); handleDelete(dir, true); }}>
                  🗑️
                </button>
              </div>
            </div>
          ))}
          {files.filter(f => f.upload_status === 'completed').map(file => {
            const { icon, type } = getFileIcon(file.name);
            return (
              <div key={`file-${file.id}`} className="file-item" onDoubleClick={() => navigate(`/preview/${file.id}`)}>
                <div className={`file-icon ${type}`}>{icon}</div>
                <div className="file-name">{file.name}</div>
                <div className="file-size">{file.sizeFormatted || formatFileSize(file.size)}</div>
                <div className="file-actions">
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); navigate(`/preview/${file.id}`); }}>
                    👁️
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); window.location.href = filesAPI.download(file.id); }}>
                    ⬇️
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); navigate('/upload', { state: { shareFileId: file.id } }); }}>
                    🔗
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setShowRenameModal({ id: file.id, name: file.name, isDir: false }); setRenameValue(file.name); }}>
                    ✏️
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setShowMoveModal({ id: file.id, name: file.name, isDir: false }); }}>
                    📤
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); handleDelete(file, false); }}>
                    🗑️
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UploadModal open={showUploadModal} onClose={() => { setShowUploadModal(false); loadData(); }} directoryId={currentDirId} />

      <Modal open={showCreateDirModal} title="新建文件夹" onClose={() => setShowCreateDirModal(false)}>
        <div className="form-group">
          <label className="form-label">文件夹名称</label>
          <input className="form-input" value={newDirName} onChange={(e) => setNewDirName(e.target.value)} placeholder="请输入文件夹名称" />
        </div>
        <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => setShowCreateDirModal(false)}>取消</button>
          <button className="btn btn-primary" onClick={handleCreateDir}>创建</button>
        </div>
      </Modal>

      <Modal open={!!showRenameModal} title="重命名" onClose={() => setShowRenameModal(null)}>
        <div className="form-group">
          <label className="form-label">新名称</label>
          <input className="form-input" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
        </div>
        <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => setShowRenameModal(null)}>取消</button>
          <button className="btn btn-primary" onClick={handleRename}>确定</button>
        </div>
      </Modal>

      <Modal open={!!showMoveModal} title={`移动 "${showMoveModal?.name || ''}"`} onClose={() => setShowMoveModal(null)}>
        <div className="form-group">
          <label className="form-label">目标文件夹</label>
          <select className="form-input" value={moveTargetId} onChange={(e) => setMoveTargetId(e.target.value)}>
            <option value="">根目录</option>
            {allDirs.filter(d => d.id !== showMoveModal?.id).map(d => (
              <option key={d.id} value={d.id}>{'　'.repeat(d.depth)}📁 {d.name}</option>
            ))}
          </select>
        </div>
        <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={() => setShowMoveModal(null)}>取消</button>
          <button className="btn btn-primary" onClick={handleMove}>确定</button>
        </div>
      </Modal>
    </div>
  );
}
