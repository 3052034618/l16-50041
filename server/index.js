const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3001;

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const CHUNK_DIR = path.join(UPLOAD_DIR, 'chunks');
const FILES_DIR = path.join(UPLOAD_DIR, 'files');

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(CHUNK_DIR)) fs.mkdirSync(CHUNK_DIR, { recursive: true });
if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use('/uploads', express.static(FILES_DIR));
app.use(express.static(path.join(__dirname, '..', 'client', 'dist')));

app.use((req, res, next) => {
  req.userId = 1;
  req.username = 'admin';
  next();
});

async function startServer() {
  const db = require('./database');
  await db.initDatabase();

  const authMiddleware = require('./middleware/auth');

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/files', authMiddleware, require('./routes/files'));
  app.use('/api/directories', authMiddleware, require('./routes/directories'));
  app.use('/api/share', require('./routes/share'));
  app.use('/api/logs', authMiddleware, require('./routes/logs'));

  app.get('*', (req, res) => {
    const indexPath = path.join(__dirname, '..', 'client', 'dist', 'index.html');
    if (fs.existsSync(indexPath)) {
      res.sendFile(indexPath);
    } else {
      res.json({ message: 'Private Cloud Storage API is running' });
    }
  });

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = { CHUNK_DIR, FILES_DIR, UPLOAD_DIR };
