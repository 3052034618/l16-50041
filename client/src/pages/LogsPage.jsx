import React, { useState, useEffect } from 'react';
import { logsAPI } from '../api';
import { formatDate, showToast } from '../utils';

export default function LogsPage() {
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ byAction: [], recent: [] });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [actionFilter, setActionFilter] = useState('');
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    logsAPI.actions().then(setActions).catch(() => {});
    logsAPI.stats().then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    loadLogs();
  }, [page, actionFilter]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const params = { page, pageSize };
      if (actionFilter) params.action = actionFilter;
      const data = await logsAPI.list(params);
      setLogs(data.logs);
      setTotal(data.total);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const getActionBadge = (action) => {
    const colorMap = {
      '上传': 'badge-success',
      '秒传': 'badge-success',
      '下载': 'badge-info',
      '预览': 'badge-info',
      '分享': 'badge-warning',
      '分享下载': 'badge-warning',
      '取消分享': 'badge-error',
      '创建文件夹': 'badge-success',
      '修改文件': 'badge-info',
      '修改文件夹': 'badge-info',
      '删除文件': 'badge-error',
      '删除文件夹': 'badge-error'
    };
    return <span className={`badge ${colorMap[action] || 'badge-info'}`}>{action}</span>;
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">操作日志</h2>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 20 }}>
        {stats.byAction.map(s => (
          <div key={s.action} style={{ background: 'white', padding: 16, borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            <div style={{ color: '#666', fontSize: 13 }}>{s.action}</div>
            <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4 }}>{s.count}</div>
          </div>
        ))}
      </div>

      <div className="toolbar">
        <div className="form-group" style={{ marginBottom: 0, minWidth: 180 }}>
          <select className="form-input" value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}>
            <option value="">全部操作</option>
            {actions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="empty-state"><p>加载中...</p></div>
      ) : logs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <p>暂无操作记录</p>
        </div>
      ) : (
        <>
          <table className="table">
            <thead>
              <tr>
                <th>操作</th>
                <th>文件/文件夹</th>
                <th>详情</th>
                <th>时间</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id}>
                  <td>{getActionBadge(log.action)}</td>
                  <td>{log.file_name || log.directory_name || '-'}</td>
                  <td style={{ fontSize: 12, color: '#666', maxWidth: 400 }}>
                    {log.details ? (
                      Object.entries(log.details).map(([k, v]) => (
                        <div key={k}>{k}: {String(v).slice(0, 50)}</div>
                      ))
                    ) : '-'}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDate(log.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 20 }}>
              <button className="btn btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(p => Math.max(1, p - 1))}>上一页</button>
              <span style={{ padding: '6px 12px' }}>第 {page} / {totalPages} 页 (共 {total} 条)</span>
              <button className="btn btn-secondary btn-sm" disabled={page === totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>下一页</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
