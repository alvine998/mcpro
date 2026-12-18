const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const ExcelJS = require('exceljs');

const storage = mkdtempSync(join(tmpdir(), 'mcpro-test-files-'));
Object.assign(process.env, {
  NODE_ENV: 'test', JWT_SECRET: 'example-integration-test-secret-not-for-deployment',
  DATA_ENCRYPTION_KEY: '1'.repeat(64), AUTH_PASSWORD_ENABLED: 'true',
  RESEND_API_KEY: 're_test_placeholder', RESEND_FROM: 'Midland <notifications@example.test>',
  R2_ACCOUNT_ID: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', R2_BUCKET_NAME: '',
  LOCAL_STORAGE_DIR: storage, S3_BUCKET: '', JOBS_ENABLED: 'false', REQUIRE_HTTPS: 'false',
});
const pino = require('pino');
const sharp = require('sharp');
const { createApp } = require('../src/app');
const { db, models: m } = require('../src/models');
const { today, dayAdd } = require('../src/services/http');
const { plannedAt, scheduleFor } = require('../src/services/schedule');
const { delays, weekly } = require('../src/jobs');
const { drain } = require('../src/services/delivery');

const otp = new Map();
const emails = [];
const fetchFromNetwork = globalThis.fetch;
let throttleReport = false;
mock.method(globalThis, 'fetch', async (url, options) => {
  if (url !== 'https://api.resend.com/emails') return fetchFromNetwork(url, options);
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.Authorization, 'Bearer re_test_placeholder');
  const body = JSON.parse(options.body);
  assert.equal(body.from, 'Midland <notifications@example.test>');
  if (body.subject === 'Kode OTP Midland') {
    const code = body.text.match(/\d{6}/)[0];
    otp.set(body.to[0], code);
    assert.ok(body.html.includes(code));
    assert.match(body.html, /user-select:\s*all/);
    assert.doesNotMatch(body.html, /onclick=|navigator\.clipboard|<button/);
  }
  emails.push({ body, key: options.headers['Idempotency-Key'] });
  if (throttleReport && body.attachments) {
    throttleReport = false;
    return Response.json({ name: 'rate_limit_exceeded' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  return Response.json({ id: randomUUID() });
});
const app = createApp({ logger: pino({ level: process.env.TEST_LOG_LEVEL || 'silent' }) });
const server = app.listen(0, '127.0.0.1');
const base = async () => {
  if (!server.listening) await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
};
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await db.close();
  rmSync(storage, { recursive: true, force: true });
});

async function request(method, path, body, token, expected = 200, headers = {}) {
  const response = await fetch(await base() + path, {
    method,
    headers: { ...headers, ...(token && { Authorization: 'Bearer ' + token }),
      ...(body !== undefined && !(body instanceof FormData) && { 'Content-Type': 'application/json' }) },
    ...(body !== undefined && { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  const format = response.headers.get('content-type') || '';
  const json = format.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
  const expectedStatuses = Array.isArray(expected) ? expected : [expected];
  assert.ok(expectedStatuses.includes(response.status), method + ' ' + path + ' HTTP ' + response.status + ' ' +
    (Buffer.isBuffer(json) ? format : JSON.stringify(json)));
  return { data: Buffer.isBuffer(json) ? json : json.data, json, headers: response.headers, status: response.status };
}
const api = (method, path, body, token, expected, headers) => request(method, '/api/v1' + path, body, token, expected, headers);

function form(fields, content, name, type) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, String(value));
  data.set('file', new Blob([content], { type }), name);
  return data;
}
async function internal(role) {
  return (await api('POST', '/auth/login-internal', { email: role + '@midland.example', password: process.env.DEMO_PASSWORD })).data.token;
}
async function otpLogin(email, role) {
  const sent = await api('POST', '/auth/request-otp', { email }, undefined, 202);
  assert.deepEqual(sent.data, { accepted: true });
  assert.ok(otp.get(email));
  const login = await api('POST', '/auth/verify-otp', { email, otpCode: otp.get(email), role });
  assert.equal(login.data.user.role, role);
  return login.data.token;
}

test('OpenAPI 3 documents authenticated paths and uploads', async () => {
  const { json } = await request('GET', '/api/openapi.json');
  assert.equal(json.openapi, '3.0.3');
  assert.equal(json.paths['/auth/request-otp'].post.responses[202].content['application/json'].example.data.accepted, true);
  assert.equal(json.paths['/media/geotag'].post.requestBody.content['multipart/form-data'].schema.properties.file.format, 'binary');
  assert.match((await request('GET', '/api/docs/')).data.toString(), /Swagger UI/);
  await api('GET', '/units', undefined, undefined, 401);
});

test('weighted baseline uses project local date and detects early delay', () => {
  const stage = { planned_start: '2026-12-01', planned_end: '2026-12-21', weight_percent: 20, progress_percent: 0 };
  assert.equal(plannedAt(stage, '2026-12-11'), 10);
  assert.equal(plannedAt(stage, '2026-12-01'), 0);
  assert.equal(plannedAt(stage, '2026-12-21'), 20);
  const instant = new Date('2026-12-10T17:30:00.000Z');
  const jakarta = scheduleFor({ overall_progress: 0 }, [stage], 'Asia/Jakarta', instant);
  assert.equal(jakarta.current.planned_progress, 10);
  assert.equal(jakarta.early, true);
});

test('MySQL pilot workflows', { skip: !process.env.MCPRO_INTEGRATION }, async t => {
  await request('GET', '/health/ready');
  const admin = await internal('admin');
  const pm = await internal('pm');
  const field = await internal('field_supervisor');
  const owner = await internal('owner');
  const finance = await internal('finance');
  const buyer = await otpLogin('buyer@midland.example', 'buyer');
  await api('POST', '/auth/verify-otp', { email: 'buyer@midland.example', otpCode: otp.get('buyer@midland.example') }, undefined, 401);
  const [project] = (await api('GET', '/projects', undefined, admin)).data;
  const [cluster] = (await api('GET', '/clusters?projectId=' + project.id, undefined, admin)).data;
  const [type] = (await api('GET', '/unit-types?projectId=' + project.id, undefined, admin)).data;
  const existing = await api('GET', '/units?limit=1&sortBy=code&sortOrder=asc', undefined, field);
  assert.equal(existing.json.pagination.total, 2);
  const visible = existing.data[0];
  assert.equal(visible.milestones.length, 7);
  assert.equal(visible.milestones.reduce((sum, stage) => sum + stage.weightPercent, 0), 100);
  const day = today(project.timezone);
  const code = 'TEST-' + randomUUID().slice(0, 8);
  const body = { code, projectId: project.id, clusterId: cluster.id, unitTypeId: type.id, saleType: 'kpr',
    estimatedHandover: day, latitude: -6.19, longitude: 106.82 };
  const otherUnit = (await api('POST', '/units', body, admin, 201)).data;
  const users = (await api('GET', '/users?role=field_supervisor&projectId=' + project.id, undefined, pm)).data;
  assert.equal(users.length, 1);
  await api('POST', '/units/' + otherUnit.id + '/assign', { supervisorId: users[0].id, contractorName: 'Kontraktor' }, pm);

  const email = 'other-' + randomUUID() + '@example.test';
  const other = (await api('POST', '/users', { role: 'buyer', email, name: 'Buyer Kedua' }, admin, 201)).data;
  const otherBuyer = await otpLogin(email, 'buyer');
  await api('POST', '/units/' + otherUnit.id + '/assign', { buyerIds: [other.id], inviteChannel: 'email' }, admin);
  await t.test('buyer unit scoping and staff authorization', async () => {
    assert.deepEqual((await api('GET', '/units?role=owner', undefined, buyer)).data.map(row => row.id), [visible.id]);
    await api('GET', '/units/' + otherUnit.id, undefined, buyer, 404);
    await api('GET', '/units/' + visible.id + '/history', undefined, otherBuyer, 404);
    await api('GET', '/field/daily-reports', undefined, buyer, 403);
    await api('GET', '/units/' + visible.id, undefined, otherBuyer, 404);
    await api('POST', '/units', body, field, 403);
    await api('GET', '/users/me', undefined, admin);
  });
  const unit = otherUnit;
  const stage = unit.milestones[0];
  const image = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#5f8552' } }).jpeg().toBuffer();
  const file = () => form({
    unitId: unit.id, milestoneId: stage.id, takenAt: new Date().toISOString(),
    latitude: -6.19, longitude: 106.82, caption: 'Foto tiang',
  }, image, 'photo.jpg', 'image/jpeg');
  const uploaded = (await api('POST', '/media/geotag', file(), field, 201)).data;
  const pendingPath = '/units/' + unit.id + '/milestones/' + stage.id + '/progress';
  let pending;
  await t.test('sync retry persists a single proposal and returns failed item identifiers', async () => {
    const payload = { unitId: unit.id, milestoneId: stage.id, progressPercent: 40, subItemIdsCompleted: [stage.subItems[0].id],
      notes: 'Laporan awal', updateDate: day, attachmentIds: [uploaded.id] };
    const items = [
      { clientOfflineId: code, actionType: 'progress_update', payload },
      { clientOfflineId: 'bad-' + code, actionType: 'progress_update', payload: { ...payload, progressPercent: 101 } },
    ];
    const first = await api('POST', '/sync/batch', { items }, field);
    assert.equal(first.data[0].status, 'synced');
    assert.equal(first.data[1].status, 'failed');
    assert.equal(first.data[1].clientOfflineId, items[1].clientOfflineId);
    const next = await api('POST', '/sync/batch', { items }, field);
    assert.equal(first.data[0].entityId, next.data[0].entityId);
    assert.equal(next.data[0].replayed, true);
    pending = first.data[0].entityId;
    const mismatch = await api('POST', '/sync/batch', { items: [{ ...items[0], payload: { ...payload, progressPercent: 45 } }] }, field);
    assert.equal(mismatch.data[0].httpStatus, 409);
    const simultaneous = { ...payload, attachmentIds: [], clientOfflineId: code + '-channels' };
    const events = await Promise.all([api('POST', pendingPath, simultaneous, field, [200, 201]), api('POST', pendingPath, simultaneous, field, [200, 201])]);
    assert.deepEqual(events.map(result => result.status).sort(), [200, 201]);
    assert.equal(events[0].data.updateId, events[1].data.updateId);
    assert.equal(await m.progress_updates.count({ where: { client_offline_id: simultaneous.clientOfflineId } }), 1);
  });
  await t.test('approval atomically publishes approved progress, file and inbox notification', async () => {
    await api('GET', '/media/' + uploaded.id + '/download', undefined, otherBuyer, 404);
    assert.equal((await api('GET', '/units/' + unit.id, undefined, otherBuyer)).data.overallProgress, 0);
    const queue = (await api('GET', '/approvals/pending?search=' + code, undefined, pm)).data;
    assert.equal(queue.find(row => row.id === pending).media[0].id, uploaded.id);
    await api('POST', '/approvals/' + pending + '/decision', { decision: 'approved' }, admin, 403);
    await api('POST', '/approvals/' + pending + '/decision', { decision: 'revision' }, pm, 422);
    await api('POST', '/approvals/' + pending + '/decision', { decision: 'approved' }, pm);
    assert.equal((await api('POST', '/approvals/' + pending + '/decision', { decision: 'approved' }, pm)).data.replayed, true);
    const stale = queue.find(row => row.id !== pending);
    await api('POST', '/approvals/' + stale.id + '/decision', { decision: 'approved' }, pm, 409);
    await api('POST', '/approvals/' + stale.id + '/decision', { decision: 'revision', comment: 'Gunakan data terbaru.' }, pm);
    const approved = (await api('GET', '/units/' + unit.id, undefined, otherBuyer)).data;
    assert.equal(approved.overallProgress, 6);
    assert.equal(approved.milestones[0].progressPercent, 40);
    assert.equal((await api('GET', '/media?unitId=' + unit.id, undefined, otherBuyer)).data[0].approvalStatus, 'approved');
    const download = await api('GET', '/media/' + uploaded.id + '/download', undefined, otherBuyer);
    assert.equal(download.headers.get('content-type'), 'image/jpeg');
    assert.notDeepEqual(download.data, image);
    const part = await api('GET', '/media/' + uploaded.id + '/download', undefined, otherBuyer, 206, { Range: 'bytes=0-15' });
    assert.deepEqual(part.data, download.data.subarray(0, 16));
    await api('GET', '/media/' + uploaded.id + '/download', undefined, buyer, 404);
    const inbox = await api('GET', '/notifications', undefined, otherBuyer);
    assert.equal(inbox.data.filter(item => item.category === 'progress').length, 1);
    await api('POST', '/notifications/read-all', undefined, otherBuyer);
    assert.ok((await api('GET', '/notifications', undefined, otherBuyer)).data.every(item => item.read));
  });
  await t.test('imports, documents, defects, reports, visits and termin', async () => {
    const csv = 'code,clusterName,blockName,unitType,estimatedHandover,latitude,longitude\n' +
      ['IMP-' + code, cluster.clusterName, cluster.blockName, type.name, day, -6.2, 106.8].join(',');
    const importData = mode => form({ projectId: project.id, mode }, csv, 'units.csv', 'text/csv');
    assert.equal((await api('POST', '/units/import', importData('preview'), admin)).data.validCount, 1);
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Units');
    sheet.addRow(['code', 'clusterName', 'blockName', 'unitType', 'estimatedHandover']);
    sheet.addRow(['XLSX-' + code, cluster.clusterName, cluster.blockName, type.name, new Date(day)]);
    const xlsx = form({ projectId: project.id, mode: 'preview' }, await book.xlsx.writeBuffer(),
      'units.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    assert.equal((await api('POST', '/units/import', xlsx, admin)).data.validCount, 1);
    assert.equal((await api('POST', '/units/import', importData('commit'), admin)).data.imported, 1);
    assert.equal((await api('POST', '/units/import', importData('commit'), admin)).data.errorCount, 1);
    const uploadedDoc = (await api('POST', '/documents', form({
      projectId: project.id, unitId: unit.id, title: 'Denah', category: 'Denah',
    }, image, 'denah.jpg', 'image/jpeg'), admin, 201)).data;
    await api('GET', '/documents/' + uploadedDoc.id + '/download', undefined, otherBuyer, 404);
    await api('PATCH', '/documents/' + uploadedDoc.id, { verified: true }, pm);
    assert.equal((await api('GET', '/documents/' + uploadedDoc.id + '/download', undefined, otherBuyer)).headers.get('content-type'), 'image/jpeg');
    await api('GET', '/documents/' + uploadedDoc.id + '/download', undefined, buyer, 404);
    const payment = (await api('POST', '/payments', {
      unitId: unit.id, terminNumber: 1, label: 'Termin', dueDate: day, amount: 10000000, status: 'upcoming',
      linkedMilestoneId: stage.id,
    }, finance, 201)).data;
    assert.equal(payment.validatedProgress, 40);
    const complaint = (await api('POST', '/tickets', { unitId: unit.id, category: 'Lainnya', title: 'Keterangan', description: 'Mohon informasi.' }, otherBuyer, 201)).data;
    await api('PATCH', '/tickets/' + complaint.id, { status: 'in_progress', reply: 'Diterima.', targetDate: dayAdd(day, -1) }, pm);
    const visit = await api('POST', '/site-visits', {
      unitId: unit.id, visitDate: dayAdd(day, 1), timeSlot: '09:00 - 11:00 WIB', visitorCount: 2,
    }, otherBuyer, 201);
    assert.equal(visit.data.timeSlot, '09:00 - 11:00 WIB');
    await api('POST', '/field/daily-reports', {
      projectId: project.id, clusterId: cluster.id, reportDate: day, weather: 'Cerah', workerCount: 10, activeUnitsCount: 1,
    }, field, 201);
    const defect = (await api('POST', '/field/defects', {
      unitId: unit.id, area: 'Lantai', description: 'Perlu dibersihkan', severity: 'minor',
      targetFixDate: day, coordinate: { latitude: -6.2, longitude: 106.8 },
    }, field, 201)).data;
    await api('PATCH', '/field/defects/' + defect.id + '/status', { status: 'fixing' }, field);
    await api('PATCH', '/field/defects/' + defect.id + '/status', { status: 'fixing' }, field);
    await api('PATCH', '/field/defects/' + defect.id + '/status', { status: 'verified' }, field);
    assert.ok((await api('GET', '/reports/export?format=pdf', undefined, owner)).data.toString().startsWith('%PDF'));
    assert.ok((await api('GET', '/reports/export?format=excel', undefined, finance)).data.subarray(0, 2).equals(Buffer.from('PK')));
    await api('POST', '/units/' + unit.id + '/handover', { signerName: 'Buyer Kedua', handoverDate: day }, otherBuyer, 409);
  });
  await t.test('baseline, escalations, announcement and weekly job', async () => {
    await api('POST', '/baseline-schedules', { unitId: unit.id, milestoneOrder: 1, plannedStart: dayAdd(day, -15), plannedEnd: dayAdd(day, -5) }, pm);
    await delays();
    assert.equal((await api('GET', '/owner/delayed-units', undefined, owner)).data.units[0].id, unit.id);
    assert.ok((await api('GET', '/owner/s-curve/' + project.id, undefined, owner)).data.length);
    assert.ok((await api('GET', '/owner/portfolio-summary', undefined, owner)).data.totalUnits >= 4);
    const ownerInbox = (await api('GET', '/notifications', undefined, owner)).data;
    assert.ok(ownerInbox.some(row => row.severity === 'critical' && row.category === 'ticket'));
    const count = (await api('POST', '/announcements', {
      audience: 'unit', projectId: project.id, unitId: unit.id, title: 'Pemberitahuan', body: 'Atur jadwal kunjungan.', channels: ['in_app', 'email'],
    }, pm, 201)).data.audienceCount;
    assert.equal(count, 1);
    const schedule = { enabled: true, dayOfWeek: new Date(day).getUTCDay(), time: '00:00', timezone: project.timezone, channels: ['email'] };
    assert.deepEqual((await api('PUT', '/owner/weekly-report/schedule', schedule, owner)).data, schedule);
    await weekly();
    await weekly();
    const [delivery] = await m.notification_deliveries.findAll({ where: { event_key: 'weekly:' + day, channel: 'email' } });
    assert.ok(delivery);
    throttleReport = true;
    const attemptStartedAt = Date.now();
    await drain();
    await delivery.reload();
    assert.equal(delivery.status, 'queued');
    assert.equal(delivery.last_error, 'RESEND_rate_limit_exceeded');
    assert.ok(delivery.next_attempt_at.getTime() >= attemptStartedAt + 60000);
    await delivery.update({ next_attempt_at: new Date() });
    await drain();
    await delivery.reload();
    assert.equal(delivery.status, 'sent');
    assert.equal(delivery.payload.emailAttachment, undefined);
    const attempts = emails.filter(email => email.body.attachments);
    assert.equal(attempts.length, 2);
    assert.ok(emails.some(record => record.body.subject === 'Undangan Midland Build Tracker' && record.body.to[0] === email));
    assert.ok(emails.some(record => record.body.subject === 'Pemberitahuan' && record.body.to[0] === email));
    assert.match(attempts[0].key, /^mcpro\/delivery\/[a-f0-9]{64}$/);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal(Buffer.from(attempts[0].body.attachments[0].content, 'base64').subarray(0, 4).toString(), '%PDF');
    assert.equal(await m.notification_deliveries.count({ where: { event_key: 'weekly:' + day } }), 1);
  });
  await t.test('100% approved progress issues one private BAST PDF', async () => {
    for (const milestone of unit.milestones) {
      const target = '/units/' + unit.id + '/milestones/' + milestone.id + '/progress';
      const proposal = (await api('POST', target, {
        updateDate: day, progressPercent: 100, subItemIdsCompleted: milestone.subItems.map(item => item.id),
      }, field, 201)).data;
      await api('POST', '/approvals/' + proposal.updateId + '/decision', { decision: 'approved' }, pm);
    }
    const payload = { signerName: 'Buyer Kedua', handoverDate: day };
    const completed = (await api('POST', '/units/' + unit.id + '/handover', payload, otherBuyer)).data;
    assert.equal(completed.overallProgress, 100);
    assert.equal(completed.handover.signed, true);
    await api('POST', '/units/' + unit.id + '/handover', payload, otherBuyer);
    const documents = (await api('GET', '/documents?category=BAST', undefined, otherBuyer)).data;
    assert.equal(documents.length, 1);
    const path = documents[0].fileUrl;
    const pdf = (await request('GET', path, undefined, otherBuyer)).data;
    await request('GET', path, undefined, buyer, 404);
    await api('PUT', '/units/' + unit.id, { ...body, code: code + '-EDIT' }, admin);
    assert.deepEqual((await request('GET', path, undefined, otherBuyer)).data, pdf);
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  });
  await t.test('short video gets processed and served in protected byte ranges', { skip: !process.env.MCPRO_VIDEO_TEST }, async () => {
    const path = join(storage, 'fixture.mp4');
    execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=size=640x480:rate=12',
      '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path]);
    const video = form({ unitId: visible.id, milestoneId: visible.milestones[0].id, mediaType: 'video',
      takenAt: new Date().toISOString(), latitude: -6.19, longitude: 106.82 }, readFileSync(path), 'fixture.mp4', 'video/mp4');
    const uploaded = (await api('POST', '/media/geotag', video, field, 201)).data;
    assert.equal(uploaded.mediaType, 'video');
    await request('GET', uploaded.imageUrl, undefined, buyer, 404);
    const result = await request('GET', uploaded.imageUrl, undefined, field, 206, { Range: 'bytes=0-19' });
    assert.equal(result.data.length, 20);
    assert.equal(result.headers.get('content-type'), 'video/mp4');
  });
  await t.test('portfolio serves a synthetic fixture of 20 projects and 3,000 units', { skip: !process.env.MCPRO_LOAD_TEST }, async t => {
    const projects = Array.from({ length: 20 }, (_, index) => ({
      id: randomUUID(), name: 'Load ' + index, code: 'LOAD-' + code + '-' + index, total_units: 150, address: 'Jakarta', timezone: 'Asia/Jakarta',
    }));
    const clusters = projects.map(item => ({ id: randomUUID(), project_id: item.id, cluster_name: 'Cluster', block_name: 'A' }));
    const unitTypes = projects.map(item => ({ id: randomUUID(), project_id: item.id, name: 'Tipe A', land_area_m2: 80, building_area_m2: 65 }));
    await db.transaction(async transaction => {
      await m.projects.bulkCreate(projects, { transaction });
      await m.cluster_blocks.bulkCreate(clusters, { transaction });
      await m.unit_types.bulkCreate(unitTypes, { transaction });
      for (let index = 0; index < projects.length; index += 1) {
        const rows = Array.from({ length: 150 }, (_, number) => ({ id: randomUUID(), code: 'UNIT-' + number,
          project_id: projects[index].id, cluster_block_id: clusters[index].id, unit_type_id: unitTypes[index].id }));
        await m.units.bulkCreate(rows, { transaction });
        await m.milestones.bulkCreate(rows.flatMap(row => visible.milestones.map(stage => ({
          unit_id: row.id, name: stage.name, order_no: stage.order, weight_percent: stage.weightPercent, sub_items_json: stage.subItems,
        }))), { transaction });
      }
    });
    const start = performance.now();
    const result = (await api('GET', '/owner/portfolio-summary', undefined, owner)).data;
    const loadProjects = result.projects.filter(project => project.projectCode.startsWith('LOAD-' + code));
    assert.equal(loadProjects.length, 20);
    assert.equal(loadProjects.reduce((sum, row) => sum + row.totalUnits, 0), 3000);
    t.diagnostic('Portfolio read with fixture: ' + Math.round(performance.now() - start) + ' ms');
    const list = await api('GET', '/units?limit=100&projectId=' + projects[0].id, undefined, owner);
    assert.equal(list.json.pagination.total, 150);
    assert.equal(list.data[0].milestones.length, 7);
  });
  await t.test('logout invalidates the active bearer token', async () => {
    await api('POST', '/auth/logout', undefined, otherBuyer);
    await api('GET', '/users/me', undefined, otherBuyer, 401);
  });
  await t.test('block sync replays accepted units after their checklists change', async () => {
    const input = { projectId: project.id, clusterId: cluster.id, stageOrder: 2,
      updateDate: day, progressPercent: 95, notes: 'Offline block', clientOfflineId: 'bulk-' + code };
    const first = (await api('POST', '/units/bulk-progress', input, field)).data;
    const accepted = first.find(result => result.unitId === visible.id);
    assert.equal(accepted.status, 'synced');
    assert.equal(first.find(result => result.unitId === unit.id).httpStatus, 409);

    const stageId = visible.milestones.find(item => item.order === input.stageOrder).id;
    const stage = await m.milestones.findByPk(stageId);
    await stage.update({ sub_items_json: stage.sub_items_json.map(item => ({ ...item, completed: true })) });

    const retry = (await api('POST', '/units/bulk-progress', input, field)).data;
    const replayed = retry.find(result => result.unitId === visible.id);
    assert.equal(replayed.replayed, true);
    assert.equal(replayed.entityId, accepted.entityId);
    const changed = (await api('POST', '/units/bulk-progress', { ...input, notes: 'Changed' }, field)).data;
    assert.equal(changed.find(result => result.unitId === visible.id).httpStatus, 409);
  });
});
