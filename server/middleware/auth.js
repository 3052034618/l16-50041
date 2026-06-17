module.exports = (req, res, next) => {
  if (req.userId) {
    req.user = { id: req.userId, username: req.username || 'admin' };
    return next();
  }
  res.status(401).json({ error: '未授权访问' });
};
