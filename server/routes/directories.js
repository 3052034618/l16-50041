const express = require('express');
const db = require('../database');
const { logOperation } = require('../utils/logger');

const router = express.Router();

function getAllDescendantIds(dirId) {
  const ids = [dirId];
  const children = db.prepare('SELECT id FROM directories WHERE parent_id = ?').all(dirId);
  for (const child of children) {
    ids.push(...getAllDescendantIds(child.id));
  }
  return ids;
}

router.get('/', (req, res) => {
  const { parentId } = req.query;
  const pId = parentId ? parseInt(parentId) : null;
  let sql = 'SELECT * FROM directories WHERE user_id = ?';
  const params = [req.userId];
  if (pId === null) {
    sql += ' AND parent_id IS NULL';
  } else {
    sql += ' AND parent_id = ?';
    params.push(pId);
  }
  sql += ' ORDER BY name ASC';
  const directories = db.prepare(sql).all(params);

  const dirsWithCounts = directories.map(dir => {
    const fileCount = db.prepare('SELECT COUNT(*) as count FROM files WHERE directory_id = ? AND user_id = ?').get(dir.id, req.userId).count;
    const subDirCount = db.prepare('SELECT COUNT(*) as count FROM directories WHERE parent_id = ? AND user_id = ?').get(dir.id, req.userId).count;
    return { ...dir, fileCount, subDirCount };
  });

  res.json(dirsWithCounts);
});

router.post('/', (req, res) => {
  const { name, parentId } = req.body;
  if (!name) {
    return res.status(400).json({ error: '文件夹名称必填' });
  }

  const pId = parentId ? parseInt(parentId) : null;

  if (pId !== null) {
    const parent = db.prepare('SELECT * FROM directories WHERE id = ? AND user_id = ?').get(pId, req.userId);
    if (!parent) {
      return res.status(400).json({ error: '父文件夹不存在' });
    }
  }

  let checkSql = 'SELECT * FROM directories WHERE name = ? AND user_id = ?';
  const checkParams = [name, req.userId];
  if (pId === null) {
    checkSql += ' AND parent_id IS NULL';
  } else {
    checkSql += ' AND parent_id = ?';
    checkParams.push(pId);
  }
  const existing = db.prepare(checkSql).get(checkParams);
  if (existing) {
    return res.status(400).json({ error: '该文件夹已存在' });
  }

  const result = db.prepare('INSERT INTO directories (name, parent_id, user_id) VALUES (?, ?, ?)')
    .run(name, pId, req.userId);

  logOperation(req.userId, '创建文件夹', { directoryId: result.lastInsertRowid, details: { name, parentId } });
  res.json({ id: result.lastInsertRowid, name, parent_id: pId, user_id: req.userId });
});

router.put('/:id', (req, res) => {
  const { name, parentId } = req.body;
  const dir = db.prepare('SELECT * FROM directories WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!dir) {
    return res.status(404).json({ error: '文件夹不存在' });
  }

  if (parentId !== undefined && parseInt(parentId) === parseInt(req.params.id)) {
    return res.status(400).json({ error: '不能移动到自身' });
  }

  if (parentId !== undefined && parentId !== null) {
    const descendants = getAllDescendantIds(parseInt(req.params.id));
    if (descendants.includes(parseInt(parentId))) {
      return res.status(400).json({ error: '不能移动到子文件夹' });
    }
  }

  const updates = [];
  const params = [];
  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name);
  }
  if (parentId !== undefined) {
    updates.push('parent_id = ?');
    params.push(parentId === null ? null : parseInt(parentId));
  }
  if (updates.length === 0) {
    return res.json(dir);
  }

  params.push(req.params.id);
  db.prepare(`UPDATE directories SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...params);

  const updated = db.prepare('SELECT * FROM directories WHERE id = ?').get(req.params.id);
  logOperation(req.userId, '修改文件夹', { directoryId: dir.id, details: { name, parentId } });
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const dir = db.prepare('SELECT * FROM directories WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!dir) {
    return res.status(404).json({ error: '文件夹不存在' });
  }

  db.prepare('DELETE FROM directories WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  logOperation(req.userId, '删除文件夹', { directoryId: dir.id, details: { name: dir.name } });
  res.json({ success: true });
});

router.get('/:id/path', (req, res) => {
  const dir = db.prepare('SELECT * FROM directories WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!dir) {
    return res.status(404).json({ error: '文件夹不存在' });
  }

  const path = [];
  let current = dir;
  while (current) {
    path.unshift({ id: current.id, name: current.name });
    current = current.parent_id
      ? db.prepare('SELECT * FROM directories WHERE id = ?').get(current.parent_id)
      : null;
  }

  res.json(path);
});

module.exports = router;
