const { createReadStream, promises: fs } = require('node:fs');
const { resolve, dirname, sep } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { env, r2Configured } = require('./env');
const { createR2Client } = require('./r2');
const { ApiError } = require('../services/http');

const r2 = r2Configured ? { client: createR2Client(env), bucket: env.R2_BUCKET_NAME } : null;
const legacy = env.S3_BUCKET ? {
  client: new S3Client({
    region: env.S3_REGION, ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
  }),
  bucket: env.S3_BUCKET,
} : null;
const root = env.NODE_ENV !== 'production' ? resolve(env.LOCAL_STORAGE_DIR) : null;

function createStorage({ r2, legacy, root }) {
  const cloud = [r2, legacy].filter(Boolean);

  function localPath(key) {
    const file = resolve(root, key);
    const prefix = root.endsWith(sep) ? root : root + sep;
    if (file === root || !file.startsWith(prefix)) throw new Error('Invalid storage key');
    return file;
  }

  async function put(key, buffer, type) {
    if (r2) {
      await r2.client.send(new PutObjectCommand({
        Bucket: r2.bucket, Key: key, Body: buffer, ContentType: type, ContentLength: buffer.length,
      }));
      return;
    }
    if (!root) throw new ApiError(503, 'Penyimpanan berkas belum dikonfigurasi.');
    const file = localPath(key);
    await fs.mkdir(dirname(file), { recursive: true, mode: 0o700 });
    await fs.writeFile(file, buffer, { mode: 0o600, flag: 'wx' });
  }

  async function remove(key) {
    const removals = cloud.map(({ client, bucket }) => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })));
    if (root) removals.push(fs.rm(localPath(key), { force: true }));
    await Promise.all(removals);
  }

  async function readCloud(key, range) {
    for (const { client, bucket } of cloud) {
      try {
        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: range }));
        return { body: object.Body, size: object.ContentLength, range: object.ContentRange };
      } catch (error) {
        if (error.name === 'InvalidRange' || error.$metadata?.httpStatusCode === 416) {
          throw new ApiError(416, 'Rentang berkas tidak valid.');
        }
        if (error.name !== 'NoSuchKey' && error.name !== 'NotFound') throw error;
      }
    }
    return null;
  }

  async function readLocal(key, range, res) {
    const file = localPath(key);
    let size;
    try {
      ({ size } = await fs.stat(file));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    if (!range) return { body: createReadStream(file), size };
    const [startText, endText] = range.slice(6).split('-');
    const start = startText ? Number(startText) : Math.max(0, size - Number(endText));
    const end = startText && endText ? Math.min(Number(endText), size - 1) : size - 1;
    if (start > end) {
      res.set('Content-Range', 'bytes */' + size);
      throw new ApiError(416, 'Rentang berkas tidak valid.');
    }
    return { body: createReadStream(file, { start, end }), size: end - start + 1, range: 'bytes ' + start + '-' + end + '/' + size };
  }

  async function download(req, res, key, type, filename) {
    const range = req.get('range');
    if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) throw new ApiError(416, 'Rentang berkas tidak valid.');
    const data = await readCloud(key, range) ?? (root ? await readLocal(key, range, res) : null);
    if (!data) throw new ApiError(404, 'Berkas tidak ditemukan.');
    res.set({ 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes', 'Content-Type': type, 'Content-Length': String(data.size) });
    if (filename) res.attachment(filename).type(type);
    if (data.range) res.status(206).set('Content-Range', data.range);
    await pipeline(data.body, res);
  }

  return { put, remove, download };
}

module.exports = { ...createStorage({ r2, legacy, root }), createStorage };
