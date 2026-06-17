const db = require('../database');

function logOperation(userId, action, { fileId = null, directoryId = null, shareId = null, details = null, ipAddress = null, userAgent = null } = {}) {
  try {
    db.prepare(`
      INSERT INTO operation_logs (user_id, action, file_id, directory_id, share_id, details, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, action, fileId, directoryId, shareId, details ? JSON.stringify(details) : null, ipAddress, userAgent);
  } catch (err) {
    console.error('Log operation error:', err);
  }
}

module.exports = { logOperation };
