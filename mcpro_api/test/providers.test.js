const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Readable } = require('node:stream');
const express = require('express');
const { createR2Client } = require('../src/config/r2');
const { createStorage } = require('../src/config/storage');
const { failure } = require('../src/services/http');

test('R2 signs private uploads and supports streaming, ranges, cleanup, and legacy S3 reads', async t => {
  const account = 'ab'.repeat(16);
  const files = new Map();
  const requests = [];
  const legacyReads = [];
  const legacyKey = 'documents/older.pdf';
  const legacyContent = Buffer.from('legacy document');
  const r2 = createR2Client({
    R2_ACCOUNT_ID: account, R2_JURISDICTION: 'eu',
    R2_ACCESS_KEY_ID: 'test-r2-access-key', R2_SECRET_ACCESS_KEY: 'test-r2-secret',
  }, {
    async handle(request) {
      requests.push(request);
      const key = decodeURIComponent(request.path.replace('/midland-private/', ''));
      if (request.method === 'PUT') {
        files.set(key, Buffer.from(request.body));
        return { response: { statusCode: 200, headers: { etag: '"test-etag"' } } };
      }
      if (request.method === 'DELETE') {
        files.delete(key);
        return { response: { statusCode: 204, headers: {} } };
      }
      const error = (status, code) => ({ response: {
        statusCode: status, headers: { 'content-type': 'application/xml' },
        body: Readable.from(['<Error><Code>' + code + '</Code><Message>Stub response</Message></Error>']),
      } });
      if (key === 'documents/denied.pdf') return error(403, 'AccessDenied');
      const buffer = files.get(key);
      if (!buffer) return error(404, 'NoSuchKey');
      if (request.headers.range) {
        const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range);
        if (Number(start) >= buffer.length) return error(416, 'InvalidRange');
        const part = buffer.subarray(Number(start), Number(end) + 1);
        return { response: {
          statusCode: 206,
          headers: { 'content-length': String(part.length), 'content-range': 'bytes ' + start + '-' + end + '/' + buffer.length },
          body: Readable.from([part]),
        } };
      }
      return { response: {
        statusCode: 200, headers: { 'content-length': String(buffer.length) }, body: Readable.from([buffer]),
      } };
    },
  });
  const store = createStorage({
    r2: { client: r2, bucket: 'midland-private' },
    legacy: { bucket: 'old-bucket', client: {
      async send(command) {
        assert.notEqual(command.constructor.name, 'PutObjectCommand');
        if (command.constructor.name === 'DeleteObjectCommand') return {};
        legacyReads.push(command.input.Key);
        if (command.input.Key === legacyKey) return { Body: Readable.from([legacyContent]), ContentLength: legacyContent.length };
        throw Object.assign(new Error('Missing legacy object'), { name: 'NoSuchKey' });
      },
    } },
  });
  const app = express();
  app.get('/download/:key', (req, res) => store.download(req, res, req.params.key, 'application/pdf', 'document.pdf'));
  app.use(failure);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const download = (key, range) => fetch('http://127.0.0.1:' + server.address().port + '/download/' + encodeURIComponent(key), {
    headers: range ? { Range: range } : {},
  });

  const key = 'documents/new file.pdf';
  const bytes = Buffer.from('%PDF private bytes');
  await store.put(key, bytes, 'application/pdf');
  const upload = requests[0];
  assert.equal(upload.hostname, account + '.eu.r2.cloudflarestorage.com');
  assert.equal(upload.path, '/midland-private/documents/new%20file.pdf');
  assert.equal(upload.headers['content-type'], 'application/pdf');
  assert.equal(upload.headers['content-length'], String(bytes.length));
  assert.match(upload.headers.authorization, /Credential=test-r2-access-key\/\d{8}\/auto\/s3\/aws4_request/);
  assert.equal(upload.headers['x-amz-acl'], undefined);
  assert.equal(upload.headers['x-amz-server-side-encryption'], undefined);
  assert.equal(upload.headers['x-amz-sdk-checksum-algorithm'], undefined);

  const full = await download(key);
  assert.equal(full.headers.get('cache-control'), 'private, no-store');
  assert.match(full.headers.get('content-disposition'), /attachment/);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), bytes);
  const partial = await download(key, 'bytes=1-3');
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get('content-range'), 'bytes 1-3/' + bytes.length);
  assert.deepEqual(Buffer.from(await partial.arrayBuffer()), bytes.subarray(1, 4));
  const invalid = await download(key, 'bytes=99-100');
  assert.equal(invalid.status, 416);
  await invalid.json();
  assert.deepEqual(Buffer.from(await (await download(legacyKey)).arrayBuffer()), legacyContent);
  const denied = await download('documents/denied.pdf');
  assert.equal(denied.status, 500);
  await denied.json();
  assert.deepEqual(legacyReads, [legacyKey]);

  await store.remove(key);
  const missing = await download(key);
  assert.equal(missing.status, 404);
  await missing.json();
});
