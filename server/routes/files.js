const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mime = require('mime-types');
const { v4: uuidv4 } = require('uuid');
const db = require('../database');
const { logOperation } = require('../utils/logger');
const { CHUNK_DIR, FILES_DIR } = require('../index');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const { md5 } = req.body;
    const chunkDir = path.join(CHUNK_DIR, md5 || uuidv4());
    if (!fs.existsSync(chunkDir)) fs.mkdirSync(chunkDir, { recursive: true });
    cb(null, chunkDir);
  },
  filename: (req, file, cb) => {
    const { chunkIndex } = req.body;
    cb(null, chunkIndex || '0');
  }
});
const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } });

function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

router.post('/check-md5', (req, res) => {
  const { md5, size, name } = req.body;
  if (!md5) {
    return res.status(400).json({ error: 'MD5必填' });
  }

  const existingFile = db.prepare('SELECT * FROM files WHERE md5 = ? AND upload_status = ?').get(md5, 'completed');
  if (existingFile) {
    if (existingFile.user_id !== req.userId) {
      const dirId = req.body.directoryId || null;
      const result = db.prepare(`
        INSERT INTO files (name, md5, size, mime_type, storage_path, directory_id, user_id, upload_status, total_chunks, uploaded_chunks)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', 0, '[]')
      `).run(
        name || existingFile.name,
        existingFile.md5,
        existingFile.size,
        existingFile.mime_type,
        existingFile.storage_path,
        dirId,
        req.userId
      );
      logOperation(req.userId, '秒传', { fileId: result.lastInsertRowid, details: { md5, size, fileName: name } });
      return res.json({ exists: true, fastUpload: true, file: { id: result.lastInsertRowid, name: name || existingFile.name, md5: existingFile.md5, size: existingFile.size, mime_type: existingFile.mime_type, storage_path: existingFile.storage_path, directory_id: dirId, user_id: req.userId, upload_status: 'completed' } });
    }
    return res.json({ exists: true, fastUpload: true, file: existingFile });
  }

  const partialFile = db.prepare("SELECT * FROM files WHERE md5 = ? AND user_id = ? AND upload_status != 'completed'").get(md5, req.userId);
  if (partialFile) {
    let uploadedChunks = [];
    try {
      uploadedChunks = JSON.parse(partialFile.uploaded_chunks || '[]');
    } catch (e) {}
    return res.json({
      exists: false,
      resume: true,
      fileId: partialFile.id,
      uploadedChunks,
      totalChunks: partialFile.total_chunks
    });
  }

  res.json({ exists: false, resume: false });
});

router.post('/init', (req, res) => {
  const { md5, size, name, totalChunks, directoryId } = req.body;
  if (!md5 || !size || !name || !totalChunks) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const mimeType = mime.lookup(name) || 'application/octet-stream';
  const storagePath = uuidv4() + path.extname(name);
  const dirId = directoryId || null;

  const result = db.prepare(`
    INSERT INTO files (name, md5, size, mime_type, storage_path, directory_id, user_id, upload_status, total_chunks, uploaded_chunks)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'uploading', ?, '[]')
  `).run(name, md5, size, mimeType, storagePath, dirId, req.userId, totalChunks);

  const chunkDir = path.join(CHUNK_DIR, md5);
  if (!fs.existsSync(chunkDir)) fs.mkdirSync(chunkDir, { recursive: true });

  res.json({ fileId: result.lastInsertRowid, storagePath });
});

router.post('/chunk', upload.single('chunk'), (req, res) => {
  const { md5, chunkIndex, fileId } = req.body;
  if (!md5 || chunkIndex === undefined) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(fileId, req.userId);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }

  let uploadedChunks = [];
  try {
    uploadedChunks = JSON.parse(file.uploaded_chunks || '[]');
  } catch (e) {}

  const idx = parseInt(chunkIndex);
  if (!uploadedChunks.includes(idx)) {
    uploadedChunks.push(idx);
    uploadedChunks.sort((a, b) => a - b);
  }

  db.prepare('UPDATE files SET uploaded_chunks = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(JSON.stringify(uploadedChunks), fileId);

  res.json({ success: true, uploadedChunks, progress: Math.round((uploadedChunks.length / file.total_chunks) * 100) });
});

router.post('/merge', (req, res) => {
  const { fileId } = req.body;
  if (!fileId) {
    return res.status(400).json({ error: 'fileId必填' });
  }

  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(fileId, req.userId);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }

  let uploadedChunks = [];
  try {
    uploadedChunks = JSON.parse(file.uploaded_chunks || '[]');
  } catch (e) {}

  if (uploadedChunks.length !== file.total_chunks) {
    return res.status(400).json({ error: '分片未上传完整', uploaded: uploadedChunks.length, total: file.total_chunks });
  }

  const chunkDir = path.join(CHUNK_DIR, file.md5);
  const targetPath = path.join(FILES_DIR, file.storage_path);

  if (!fs.existsSync(path.dirname(targetPath))) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const writeStream = fs.createWriteStream(targetPath);
  for (let i = 0; i < file.total_chunks; i++) {
    const chunkPath = path.join(chunkDir, i.toString());
    if (fs.existsSync(chunkPath)) {
      const data = fs.readFileSync(chunkPath);
      writeStream.write(data);
    }
  }
  writeStream.end();

  writeStream.on('finish', () => {
    try { fs.rmSync(chunkDir, { recursive: true, force: true }); } catch (e) {}
    db.prepare("UPDATE files SET upload_status = 'completed', uploaded_chunks = '[]', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(fileId);
    logOperation(req.userId, '上传', { fileId, details: { fileName: file.name, size: file.size, md5: file.md5 } });
    res.json({ success: true, file: { ...file, upload_status: 'completed', sizeFormatted: formatFileSize(file.size) } });
  });

  writeStream.on('error', (err) => {
    console.error('Merge error:', err);
    res.status(500).json({ error: '合并失败' });
  });
});

router.get('/list', (req, res) => {
  const { directoryId } = req.query;
  const dirId = directoryId ? parseInt(directoryId) : null;

  let fileSql = 'SELECT f.* FROM files f WHERE f.user_id = ?';
  const fileParams = [req.userId];
  if (dirId === null) {
    fileSql += ' AND f.directory_id IS NULL';
  } else {
    fileSql += ' AND f.directory_id = ?';
    fileParams.push(dirId);
  }
  fileSql += ' ORDER BY f.created_at DESC';
  const files = db.prepare(fileSql).all(fileParams);

  let dirSql = 'SELECT * FROM directories WHERE user_id = ?';
  const dirParams = [req.userId];
  if (dirId === null) {
    dirSql += ' AND parent_id IS NULL';
  } else {
    dirSql += ' AND parent_id = ?';
    dirParams.push(dirId);
  }
  dirSql += ' ORDER BY name ASC';
  const directories = db.prepare(dirSql).all(dirParams);

  res.json({
    files: files.map(f => ({ ...f, sizeFormatted: formatFileSize(f.size) })),
    directories
  });
});

router.get('/tree', (req, res) => {
  function buildTree(parentId) {
    let sql = 'SELECT * FROM directories WHERE user_id = ?';
    const params = [req.userId];
    if (parentId === null || parentId === undefined) {
      sql += ' AND parent_id IS NULL';
    } else {
      sql += ' AND parent_id = ?';
      params.push(parentId);
    }
    sql += ' ORDER BY name ASC';
    const dirs = db.prepare(sql).all(params);
    return dirs.map(dir => ({
      ...dir,
      type: 'directory',
      children: buildTree(dir.id)
    }));
  }
  const tree = buildTree(null);
  res.json(tree);
});

router.get('/:id', (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }
  res.json({ ...file, sizeFormatted: formatFileSize(file.size) });
});

router.put('/:id', (req, res) => {
  const { name, directoryId } = req.body;
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }

  const updates = [];
  const params = [];
  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name);
  }
  if (directoryId !== undefined) {
    updates.push('directory_id = ?');
    params.push(directoryId === null || directoryId === '' ? null : parseInt(directoryId));
  }
  if (updates.length === 0) {
    return res.json({ ...file, sizeFormatted: formatFileSize(file.size) });
  }

  params.push(req.params.id);
  db.prepare(`UPDATE files SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
  logOperation(req.userId, '修改文件', { fileId: file.id, details: { name, directoryId } });
  res.json({ ...updated, sizeFormatted: formatFileSize(updated.size) });
});

router.delete('/:id', (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!file) {
    return res.status(404).json({ error: '文件不存在' });
  }

  const sameMd5Count = db.prepare("SELECT COUNT(*) as count FROM files WHERE md5 = ? AND upload_status = 'completed'").get(file.md5).count;

  db.prepare('DELETE FROM files WHERE id = ?').run(req.params.id);

  if (sameMd5Count <= 1) {
    const filePath = path.join(FILES_DIR, file.storage_path);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) {}
    }
  }

  logOperation(req.userId, '删除文件', { fileId: file.id, details: { fileName: file.name } });
  res.json({ success: true });
});

router.get('/:id/download', (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!file || file.upload_status !== 'completed') {
    return res.status(404).json({ error: '文件不存在或未上传完成' });
  }

  const filePath = path.join(FILES_DIR, file.storage_path);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件物理不存在' });
  }

  logOperation(req.userId, '下载', { fileId: file.id, details: { fileName: file.name } });
  res.download(filePath, file.name);
});

router.get('/:id/preview', (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!file || file.upload_status !== 'completed') {
    return res.status(404).json({ error: '文件不存在或未上传完成' });
  }

  const filePath = path.join(FILES_DIR, file.storage_path);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件物理不存在' });
  }

  const ext = path.extname(file.name).toLowerCase();
  const previewTypes = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.pdf', '.mp4', '.webm', '.ogg', '.mp3', '.wav', '.txt', '.md', '.json', '.html', '.css', '.js'];
  const isPreviewable = previewTypes.includes(ext);

  if (isPreviewable) {
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    logOperation(req.userId, '预览', { fileId: file.id, details: { fileName: file.name } });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.json({ previewable: false, message: '该文件类型不支持预览，请下载查看' });
  }
});

module.exports = router;
