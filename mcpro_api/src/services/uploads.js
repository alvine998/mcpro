const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { mkdtemp, writeFile, readFile, rm, stat } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const sharp = require('sharp');
const multer = require('multer');
const storage = require('../config/storage');
const { ensure, ApiError } = require('./http');
const run = promisify(execFile);
const mime = {
  picture: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
  movie: ['video/mp4', 'video/quicktime'],
  document: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
};
const upload = (limit = 15, requiredField = 'file') => multer({
  limits: { fileSize: limit * 1024 * 1024, files: 1, fields: 25, fieldSize: 1024 * 64 },
}).single(requiredField);
async function detect(buffer, allowed) {
  const { fileTypeFromBuffer } = await import('file-type');
  let file;
  try { file = await fileTypeFromBuffer(buffer); } catch { /* Invalid signature. */ }
  ensure(file && allowed.includes(file.mime), 422, 'Jenis berkas tidak valid.');
  return file;
}
function escapeXml(text) {
  return text.replace(/[<>&"']/g, value => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[value]);
}
function stampSvg(width, font, watermark) {
  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + font * 2 + '">' +
    '<rect width="100%" height="100%" fill="black" opacity=".72"/><text x="' + font * 0.4 + '" y="' + font * 1.35 + '" fill="white" font-family="sans-serif" font-size="' +
    font + '">' + escapeXml(watermark) + '</text></svg>');
}
async function picture(buffer, watermark) {
  await detect(buffer, mime.picture);
  try {
    const image = await sharp(buffer, { limitInputPixels: 60_000_000 }).rotate()
      .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .toBuffer({ resolveWithObject: true });
    ensure(image.info.width >= 240 && image.info.height >= 120, 422, 'Resolusi foto minimal 240 × 120 piksel.');
    const font = Math.min(28, Math.floor(image.info.width / (watermark.length * 0.62)), Math.floor(image.info.height / 5));
    const overlay = stampSvg(image.info.width, font, watermark);
    return await sharp(image.data).composite([{ input: overlay, gravity: 'south' }])
      .jpeg({ quality: 76, mozjpeg: true }).toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, 'Foto tidak dapat diproses.');
  }
}
async function movie(buffer, watermark) {
  const type = await detect(buffer, mime.movie);
  const temp = await mkdtemp(join(tmpdir(), 'mcpro-media-'));
  try {
    const input = join(temp, 'input.' + type.ext);
    const output = join(temp, 'upload.mp4');
    const label = join(temp, 'stamp.png');
    await writeFile(input, buffer);
    await sharp(stampSvg(440, 15, watermark)).png().toFile(label);
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', input],
      { timeout: 8000, maxBuffer: 65536 });
    const seconds = Number(stdout.trim());
    ensure(seconds > 0 && seconds <= 90, 422, 'Durasi video harus antara 0 dan 90 detik.');
    const filter = "scale=w=1280:h=1280:force_original_aspect_ratio=decrease:force_divisible_by=2," +
      "pad=w='max(iw,440)':h='max(ih,120)':x=(ow-iw)/2:y=(oh-ih)/2[video];[video][1:v]overlay=0:H-h[stamped]";
    await run('ffmpeg', ['-nostdin', '-loglevel', 'error', '-i', input, '-i', label, '-t', '90',
      '-filter_complex', filter, '-map', '[stamped]', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'fast', '-crf', '26',
      '-c:a', 'aac', '-map_metadata', '-1', '-movflags', '+faststart', output], { timeout: 65000, maxBuffer: 65536 });
    ensure((await stat(output)).size <= 30 * 1024 * 1024, 413, 'Video terlalu besar setelah diproses.');
    return await readFile(output);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.code === 'ENOENT') throw new ApiError(503, 'Pemrosesan video belum tersedia.');
    throw new ApiError(422, 'Video tidak dapat diproses.');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
async function stored(prefix, buffer, allowed) {
  const file = await detect(buffer, allowed);
  const key = prefix + '/' + randomUUID() + '.' + file.ext;
  await storage.put(key, buffer, file.mime);
  return { key, type: file.mime, size: buffer.length };
}
async function withFile(file, operation) {
  try {
    return await operation();
  } catch (error) {
    if (file) await storage.remove(file.key).catch(() => {});
    throw error;
  }
}
module.exports = { upload, mime, detect, picture, movie, stored, withFile };
