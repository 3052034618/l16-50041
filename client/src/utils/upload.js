import SparkMD5 from 'spark-md5';
import { filesAPI } from '../api';

export const CHUNK_SIZE = 5 * 1024 * 1024;

export function computeFileMD5(file, onProgress) {
  return new Promise((resolve, reject) => {
    const chunks = Math.ceil(file.size / CHUNK_SIZE);
    const spark = new SparkMD5.ArrayBuffer();
    const fileReader = new FileReader();
    let currentChunk = 0;

    fileReader.onload = (e) => {
      spark.append(e.target.result);
      currentChunk++;
      if (onProgress) {
        onProgress(Math.round((currentChunk / chunks) * 100));
      }
      if (currentChunk < chunks) {
        loadNext();
      } else {
        resolve(spark.end());
      }
    };

    fileReader.onerror = () => {
      reject(new Error('MD5计算失败'));
    };

    function loadNext() {
      const start = currentChunk * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      fileReader.readAsArrayBuffer(file.slice(start, end));
    }

    loadNext();
  });
}

export function createChunks(file) {
  const chunks = [];
  const total = Math.ceil(file.size / CHUNK_SIZE);
  for (let i = 0; i < total; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    chunks.push({
      index: i,
      blob: file.slice(start, end)
    });
  }
  return chunks;
}

export async function uploadFile({ file, directoryId = null, onProgress, onStatus }) {
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  let md5;
  let fileId;
  let uploadedChunks = [];

  try {
    if (onStatus) onStatus('计算文件MD5...');
    md5 = await computeFileMD5(file, (p) => {
      if (onProgress) onProgress(Math.round(p * 0.1));
    });

    if (onStatus) onStatus('检查秒传...');
    const checkResult = await filesAPI.checkMD5({
      md5,
      size: file.size,
      name: file.name,
      directoryId
    });

    if (checkResult.exists && checkResult.fastUpload) {
      if (onStatus) onStatus('秒传成功！');
      if (onProgress) onProgress(100);
      return { success: true, fast: true, file: checkResult.file };
    }

    if (checkResult.resume) {
      fileId = checkResult.fileId;
      uploadedChunks = checkResult.uploadedChunks || [];
      if (onStatus) onStatus(`断点续传，已上传 ${uploadedChunks.length}/${totalChunks} 分片`);
    } else {
      if (onStatus) onStatus('初始化上传...');
      const initResult = await filesAPI.initUpload({
        md5,
        size: file.size,
        name: file.name,
        totalChunks,
        directoryId
      });
      fileId = initResult.fileId;
    }

    const chunks = createChunks(file);
    const pendingChunks = chunks.filter(c => !uploadedChunks.includes(c.index));
    const concurrency = 3;
    let completed = uploadedChunks.length;

    if (onStatus) onStatus(`上传分片中 ${completed}/${totalChunks}...`);

    async function uploadPool() {
      while (pendingChunks.length > 0) {
        const batch = pendingChunks.splice(0, concurrency);
        const promises = batch.map(chunk => {
          const formData = new FormData();
          formData.append('chunk', chunk.blob);
          formData.append('md5', md5);
          formData.append('chunkIndex', chunk.index);
          formData.append('fileId', fileId);

          return filesAPI.uploadChunk(formData)
            .then(() => {
              completed++;
              const progress = Math.round(10 + (completed / totalChunks) * 85);
              if (onProgress) onProgress(progress);
              if (onStatus) onStatus(`上传分片中 ${completed}/${totalChunks}...`);
            })
            .catch((err) => {
              pendingChunks.push(chunk);
              throw err;
            });
        });

        try {
          await Promise.all(promises);
        } catch (e) {
          // continue
        }
      }
    }

    await uploadPool();

    if (onStatus) onStatus('合并分片...');
    if (onProgress) onProgress(95);

    const mergeResult = await filesAPI.mergeChunks({ fileId });
    if (onProgress) onProgress(100);
    if (onStatus) onStatus('上传完成！');

    return { success: true, fast: false, file: mergeResult.file };
  } catch (err) {
    if (onStatus) onStatus(`上传失败: ${err.message}`);
    return { success: false, error: err.message };
  }
}
