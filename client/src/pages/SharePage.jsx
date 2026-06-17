import React, { useState, useEffect } from 'react';
import { shareAPI } from '../api';
import { formatFileSize, formatDate, showToast } from '../utils';
import Modal from '../components/Modal.jsx';

export default function SharePage() {
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDetail, setShowDetail] = useState(null);
  const [detailData, setDetailData] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await shareAPI.list();
      setShares(data);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDelete = async (token) => {
    if (!confirm('确定要取消该分享吗？')) return;
    try {
      await shareAPI.remove(token);
      showToast('已取消分享', 'success');
      loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleViewDetail = async (token) => {
    setShowDetail(token);
    try {
      const data = await shareAPI.getInfo(token);
      setDetailData(data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCopyLink = (token) => {
    const url = `${window.location.origin}/s/${token}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('链接已复制', 'success');
    });
  };

  const getBadge = (share) => {
    if (share.expired) return <span className="badge badge-error">已过期</span>;
    if (share.maxedOut) return <span className="badge badge-warning">次数用尽</span>;
    return <span className="badge badge-success">有效</span>;
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">分享管理</h2>
      </div>

      {loading ? (
        <div className="empty-state"><p>加载中...</p></div>
      ) : shares.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔗</div>
          <p>暂无分享记录</p>
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>文件名</th>
              <th>大小</th>
              <th>下载次数</th>
              <th>有效期</th>
              <th>状态</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {shares.map(share => (
              <tr key={share.id}>
                <td>{share.file_name}</td>
                <td>{formatFileSize(share.file_size)}</td>
                <td>{share.download_count}{share.max_downloads ? ` / ${share.max_downloads}` : ''}</td>
                <td>{share.expire_at ? formatDate(share.expire_at) : '永久'}</td>
                <td>{getBadge(share)}</td>
                <td>{formatDate(share.created_at)}</td>
                <td>
                  <div className="btn-group">
                    <button className="btn btn-secondary btn-sm" onClick={() => handleViewDetail(share.token)}>详情</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleCopyLink(share.token)}>复制链接</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(share.token)}>取消</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal open={!!showDetail} title="分享详情" onClose={() => { setShowDetail(null); setDetailData(null); }}>
        {detailData && (
          <div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 500, fontSize: 16 }}>{detailData.file.name}</div>
              <div style={{ color: '#666', fontSize: 13, marginTop: 4 }}>
                {formatFileSize(detailData.file.size)} · 创建于 {formatDate(detailData.createdAt)}
              </div>
            </div>
            <div style={{ marginBottom: 12 }}>
              <div className="form-label">分享链接</div>
              <div className="share-link-box">
                <input value={`${window.location.origin}/s/${detailData.token}`} readOnly />
                <button className="btn btn-primary btn-sm" onClick={() => handleCopyLink(detailData.token)}>复制</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div className="form-label">下载次数</div>
                <div>{detailData.downloadCount}{detailData.maxDownloads ? ` / ${detailData.maxDownloads}` : ' (无限)'}</div>
              </div>
              <div>
                <div className="form-label">有效期</div>
                <div>{detailData.expireAt ? formatDate(detailData.expireAt) : '永久有效'}</div>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              {detailData.valid ? (
                <span className="badge badge-success">链接有效</span>
              ) : detailData.expired ? (
                <span className="badge badge-error">链接已过期</span>
              ) : (
                <span className="badge badge-warning">下载次数已用尽</span>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
