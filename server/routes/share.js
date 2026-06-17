const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const db = require('../database');
const { logOperation } = require('../utils/logger');
const { FILES_DIR } = require('../index');

const router = express.Router();

router.post('/create', (req, res) => {
  const { fileId, expireAt, maxDownloads } = req.body;
  const userId = req.userId || req.body.userId;

  if (!fileId || !userId) {
    return res.status(400).json({ error: 'fileId必填' });
  }

  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(fileId, userId);
  if (!file || file.upload_status !== 'completed') {
    return res.status(404).json({ error: '文件不存在或未上传完成' });
  }

  const token = uuidv4().replace(/-/g, '') + crypto.randomBytes(8).toString('hex');

  const result = db.prepare(`
    INSERT INTO shares (token, file_id, user_id, expire_at, max_downloads)
    VALUES (?, ?, ?, ?, ?)
  `).run(token, fileId, userId, expireAt || null, maxDownloads || null);

  const shareUrl = `/share/${token}`;
  logOperation(userId, '分享', { fileId, shareId: result.lastInsertRowid, details: { expireAt, maxDownloads, token } });

  res.json({
    id: result.lastInsertRowid,
    token,
    url: shareUrl,
    fullUrl: `${req.protocol}://${req.get('host')}${shareUrl}`,
    expireAt,
    maxDownloads
  });
});

router.get('/verify/:token', (req, res) => {
  const { token } = req.params;
  const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(token);
  if (!share) {
    return res.status(404).json({ error: '分享链接不存在', valid: false });
  }

  if (share.expire_at && new Date(share.expire_at) < new Date()) {
    return res.status(410).json({ error: '分享链接已过期', valid: false });
  }

  if (share.max_downloads && share.download_count >= share.max_downloads) {
    return res.status(410).json({ error: '分享链接已达到最大下载次数', valid: false });
  }

  const file = db.prepare('SELECT id, name, size, mime_type FROM files WHERE id = ?').get(share.file_id);
  if (!file) {
    return res.status(404).json({ error: '文件已被删除', valid: false });
  }

  res.json({
    valid: true,
    file,
    expireAt: share.expire_at,
    remainingDownloads: share.max_downloads ? share.max_downloads - share.download_count : null
  });
});

router.get('/:token', (req, res) => {
  const { token } = req.params;
  const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(token);
  if (!share) {
    return res.status(404).json({ error: '分享链接不存在' });
  }

  if (share.expire_at && new Date(share.expire_at) < new Date()) {
    return res.status(410).json({ error: '分享链接已过期' });
  }

  if (share.max_downloads && share.download_count >= share.max_downloads) {
    return res.status(410).json({ error: '分享链接已达到最大下载次数' });
  }

  const file = db.prepare('SELECT * FROM files WHERE id = ?').get(share.file_id);
  if (!file || file.upload_status !== 'completed') {
    return res.status(404).json({ error: '文件不存在或未上传完成' });
  }

  const filePath = path.join(FILES_DIR, file.storage_path);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件物理不存在' });
  }

  db.prepare('UPDATE shares SET download_count = download_count + 1 WHERE id = ?').run(share.id);
  logOperation(share.user_id, '分享下载', { fileId: file.id, shareId: share.id, details: { token, fileName: file.name } });

  const ext = path.extname(file.name).toLowerCase();
  const previewTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.pdf', '.mp4', '.webm', '.ogg', '.mp3', '.wav', '.txt'];
  const isPreviewable = previewTypes.includes(ext);

  if (isPreviewable) {
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
  } else {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
  }
  fs.createReadStream(filePath).pipe(res);
});

router.get('/:token/info', (req, res) => {
  const { token } = req.params;
  const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(token);
  if (!share) {
    return res.status(404).json({ error: '分享链接不存在' });
  }

  const file = db.prepare('SELECT id, name, size, mime_type, created_at FROM files WHERE id = ?').get(share.file_id);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }

  const expired = share.expire_at && new Date(share.expire_at) < new Date();
  const maxedOut = share.max_downloads && share.download_count >= share.max_downloads;

  res.json({
    token,
    file,
    expireAt: share.expire_at,
    downloadCount: share.download_count,
    maxDownloads: share.max_downloads,
    createdAt: share.created_at,
    expired,
    maxedOut,
    valid: !expired && !maxedOut
  });
});

router.delete('/:token', (req, res) => {
  const userId = req.userId || req.body.userId;
  const share = db.prepare('SELECT * FROM shares WHERE token = ? AND user_id = ?').get(req.params.token, userId);
  if (!share) {
    return res.status(404).json({ error: '分享链接不存在' });
  }

  db.prepare('DELETE FROM shares WHERE id = ?').run(share.id);
  logOperation(userId, '取消分享', { fileId: share.file_id, shareId: share.id, details: { token: req.params.token } });
  res.json({ success: true });
});

router.get('/user/list', (req, res) => {
  const userId = req.userId || req.query.userId;
  if (!userId) {
    return res.status(400).json({ error: 'userId必填' });
  }

  const shares = db.prepare(`
    SELECT s.*, f.name as file_name, f.size as file_size, f.mime_type
    FROM shares s
    JOIN files f ON s.file_id = f.id
    WHERE s.user_id = ?
    ORDER BY s.created_at DESC
  `).all(userId);

  res.json(shares.map(s => ({
    ...s,
    expired: s.expire_at && new Date(s.expire_at) < new Date(),
    maxedOut: s.max_downloads && s.download_count >= s.max_downloads
  })));
});

module.exports = router;
