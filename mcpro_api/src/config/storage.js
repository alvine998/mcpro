const { createReadStream, promises: fs } = require('node:fs');
const { resolve, dirname } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { env } = require('./env');
const { ApiError } = require('../services/http');

const root = resolve(env.LOCAL_STORAGE_DIR);
const s3 = env.S3_BUCKET ? new S3Client({
  region: env.S3_REGION, ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
}) : null;
function localPath(key) {
  const file = resolve(root, key);
  if (!file.startsWith(root + '/')) throw new Error('Invalid storage key');
  return file;
}
async function put(key, buffer, type) {
  if (s3) {
    await s3.send(new PutObjectCommand({
      Bucket: env.S3_BUCKET, Key: key, Body: buffer, ContentType: type,
      ServerSideEncryption: env.S3_KMS_KEY_ID ? 'aws:kms' : 'AES256', ...(env.S3_KMS_KEY_ID && { SSEKMSKeyId: env.S3_KMS_KEY_ID }),
    }));
    return;
  }
  const file = localPath(key);
  await fs.mkdir(dirname(file), { recursive: true, mode: 0o700 });
  await fs.writeFile(file, buffer, { mode: 0o600, flag: 'wx' });
}
async function remove(key) {
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  else await fs.rm(localPath(key), { force: true });
}
async function download(req, res, key, type, filename) {
  let range = req.get('range');
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) throw new ApiError(416, 'Rentang berkas tidak valid.');
  let data;
  try {
    if (s3) {
      const object = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Range: range }));
      data = { body: object.Body, size: object.ContentLength, range: object.ContentRange };
    } else {
      const file = localPath(key);
      const { size } = await fs.stat(file);
      if (!range) data = { body: createReadStream(file), size };
      else {
        const [startText, endText] = range.slice(6).split('-');
        const start = startText ? Number(startText) : Math.max(0, size - Number(endText));
        const end = startText && endText ? Math.min(Number(endText), size - 1) : size - 1;
        if (start > end) {
          res.set('Content-Range', 'bytes */' + size);
          throw new ApiError(416, 'Rentang berkas tidak valid.');
        }
        data = { body: createReadStream(file, { start, end }), size: end - start + 1, range: 'bytes ' + start + '-' + end + '/' + size };
      }
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error.name === 'NoSuchKey') throw new ApiError(404, 'Berkas tidak ditemukan.');
    if (error.name === 'InvalidRange') throw new ApiError(416, 'Rentang berkas tidak valid.');
    throw error;
  }
  res.set({ 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Type': type, 'Content-Length': String(data.size) });
  if (filename) res.attachment(filename).type(type);
  if (data.range) res.status(206).set('Content-Range', data.range);
  await pipeline(data.body, res);
}
module.exports = { put, remove, download };
