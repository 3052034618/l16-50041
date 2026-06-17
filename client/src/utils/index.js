export function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const pad = (n) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getFileIcon(name) {
  const ext = name.split('.').pop().toLowerCase();
  const iconMap = {
    folder: '📁',
    image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico'],
    video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
    audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
    pdf: ['pdf'],
    doc: ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'rtf'],
    archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'],
    code: ['js', 'ts', 'jsx', 'tsx', 'html', 'css', 'scss', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'php', 'rb'],
    data: ['json', 'xml', 'csv', 'sql', 'db']
  };

  if (iconMap.image.includes(ext)) return { icon: '🖼️', type: 'image' };
  if (iconMap.video.includes(ext)) return { icon: '🎬', type: 'video' };
  if (iconMap.audio.includes(ext)) return { icon: '🎵', type: 'audio' };
  if (iconMap.pdf.includes(ext)) return { icon: '📕', type: 'pdf' };
  if (iconMap.doc.includes(ext)) return { icon: '📄', type: 'doc' };
  if (iconMap.archive.includes(ext)) return { icon: '🗜️', type: 'archive' };
  if (iconMap.code.includes(ext)) return { icon: '💻', type: 'code' };
  if (iconMap.data.includes(ext)) return { icon: '📊', type: 'data' };
  return { icon: '📄', type: 'other' };
}

export function isPreviewable(name) {
  const ext = name.split('.').pop().toLowerCase();
  const previewable = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'pdf', 'mp4', 'webm', 'ogg', 'mp3', 'wav', 'txt', 'md'];
  return previewable.includes(ext);
}

export function showToast(message, type = 'info', duration = 3000) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, duration);
}
