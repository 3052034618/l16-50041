const express = require('express');
const db = require('../database');

const router = express.Router();

const ACTION_TYPES = {
  '上传': 'upload',
  '秒传': 'fast_upload',
  '下载': 'download',
  '预览': 'preview',
  '分享': 'share',
  '分享下载': 'share_download',
  '取消分享': 'cancel_share',
  '创建文件夹': 'create_directory',
  '修改文件': 'update_file',
  '修改文件夹': 'update_directory',
  '删除文件': 'delete_file',
  '删除文件夹': 'delete_directory'
};

router.get('/', (req, res) => {
  const { action, page = 1, pageSize = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(pageSize);

  let query = `
    SELECT l.*, u.username, f.name as file_name, d.name as directory_name
    FROM operation_logs l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN files f ON l.file_id = f.id
    LEFT JOIN directories d ON l.directory_id = d.id
    WHERE l.user_id = ?
  `;
  const params = [req.userId];

  if (action) {
    query += ' AND l.action = ?';
    params.push(action);
  }

  query += ' ORDER BY l.created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(pageSize), offset);

  const logs = db.prepare(query).all(...params);

  let countQuery = 'SELECT COUNT(*) as total FROM operation_logs WHERE user_id = ?';
  const countParams = [req.userId];
  if (action) {
    countQuery += ' AND action = ?';
    countParams.push(action);
  }
  const { total } = db.prepare(countQuery).get(...countParams);

  res.json({
    logs: logs.map(log => ({
      ...log,
      details: log.details ? JSON.parse(log.details) : null
    })),
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

router.get('/actions', (req, res) => {
  res.json(Object.keys(ACTION_TYPES));
});

router.get('/stats', (req, res) => {
  const stats = db.prepare(`
    SELECT 
      action,
      COUNT(*) as count
    FROM operation_logs 
    WHERE user_id = ?
    GROUP BY action
    ORDER BY count DESC
  `).all(req.userId);

  const recent = db.prepare(`
    SELECT l.*, u.username
    FROM operation_logs l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE l.user_id = ?
    ORDER BY l.created_at DESC
    LIMIT 10
  `).all(req.userId);

  res.json({
    byAction: stats,
    recent: recent.map(log => ({
      ...log,
      details: log.details ? JSON.parse(log.details) : null
    }))
  });
});

module.exports = router;
