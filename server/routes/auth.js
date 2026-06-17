const express = require('express');
const crypto = require('crypto');
const db = require('../database');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码必填' });
  }
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  const user = db.prepare('SELECT id, username FROM users WHERE username = ? AND password = ?').get(username, hash);
  if (!user) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }
  res.json({ user, token: 'demo-token-' + user.id });
});

router.post('/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码必填' });
  }
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  try {
    const result = db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run(username, hash);
    res.json({ id: result.lastInsertRowid, username });
  } catch (err) {
    res.status(400).json({ error: '用户名已存在' });
  }
});

module.exports = router;
