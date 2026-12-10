const nodemailer = require('nodemailer');
const { Op } = require('sequelize');
const { env } = require('../config/env');
const { db, models: m } = require('../models');
const { decrypt } = require('./crypto');

let transport;
function channels() {
  return ['in_app', ...(env.SMTP_HOST || env.MAIL_TRANSPORT === 'json' ? ['email'] : []),
    ...(env.FIREBASE_ENABLED ? ['push'] : []), ...(env.WHATSAPP_GATEWAY_URL ? ['whatsapp'] : [])];
}
async function mail(to, subject, text, options = {}) {
  if (!transport) {
    if (!env.SMTP_HOST && env.MAIL_TRANSPORT !== 'json') {
      const error = new Error('Layanan email belum dikonfigurasi.');
      error.status = 503;
      throw error;
    }
    transport = nodemailer.createTransport(env.MAIL_TRANSPORT === 'json' ? { jsonTransport: true } : {
      host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, requireTLS: env.SMTP_PORT !== 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
    });
  }
  return transport.sendMail({ from: env.SMTP_FROM || 'midland@localhost.test', to, subject, text, ...options });
}
async function notify(recipientIds, event, transaction) {
  const users = await m.users.findAll({ where: { id: [...new Set(recipientIds)], is_active: true }, transaction });
  if (!users.length) return;
  const requested = event.channels ?? ['in_app', 'push', 'whatsapp'];
  const enabled = channels();
  const inbox = [];
  const outbox = [];
  for (const user of users) {
    const payload = { title: event.title, body: event.body, projectId: event.projectId, unitId: event.unitId, ...(event.report && { report: true }) };
    if (requested.includes('in_app')) inbox.push({
      user_id: user.id, event_key: event.key, title: event.title, body: event.body,
      category: event.category, severity: event.severity || 'info', project_id: event.projectId, unit_id: event.unitId,
    });
    for (const channel of requested) {
      if (channel === 'in_app' || !enabled.includes(channel)) continue;
      if (channel === 'push' && !user.push_notif) continue;
      if (channel === 'whatsapp' && (!user.wa_notif || !user.phone || !user.consent_at)) continue;
      outbox.push({ user_id: user.id, event_key: event.key, channel, payload, next_attempt_at: new Date() });
    }
  }
  if (inbox.length) await m.notifications.bulkCreate(inbox, { transaction, updateOnDuplicate: ['event_key'] });
  if (outbox.length) await m.notification_deliveries.bulkCreate(outbox, { transaction, updateOnDuplicate: ['event_key'] });
}
async function unitBuyers(unitId, transaction) {
  const mappings = await m.unit_buyers.findAll({ where: { unit_id: unitId }, transaction });
  const buyers = await m.buyers.findAll({ where: { id: mappings.map(row => row.buyer_id) }, transaction });
  return buyers.map(buyer => buyer.user_id);
}
async function projectStaff(projectId, roles, transaction) {
  const members = await m.project_members.findAll({ where: { project_id: projectId }, transaction });
  const staff = await m.users.findAll({
    where: {
      is_active: true,
      ...(roles.includes('owner') ? { [Op.or]: [{ id: members.map(row => row.user_id) }, { '$role.code$': 'owner' }] }
        : { id: members.map(row => row.user_id) }),
    },
    include: [{ association: 'role', required: true, where: { code: roles } }], transaction,
  });
  return staff.map(user => user.id);
}
async function push(user, payload) {
  const { getApps, initializeApp } = require('firebase-admin/app');
  const { getMessaging } = require('firebase-admin/messaging');
  const app = getApps()[0] || initializeApp();
  const devices = await m.devices.findAll({ where: { user_id: user.id } });
  const messaging = getMessaging(app);
  const results = await Promise.allSettled(devices.map(async device => {
    try {
      await messaging.send({
        token: decrypt(device.fcm_token), notification: { title: payload.title, body: payload.body.slice(0, 400) },
        data: { unitId: payload.unitId || '', eventKey: payload.eventKey },
        android: { collapseKey: payload.eventKey }, apns: { headers: { 'apns-collapse-id': payload.eventKey.slice(-64) } },
      });
    } catch (error) {
      if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(error.code)) {
        await device.destroy();
        return;
      }
      throw error;
    }
  }));
  const rejection = results.find(result => result.status === 'rejected');
  if (rejection) throw rejection.reason;
}
async function deliver(row) {
  const user = await m.users.findByPk(row.user_id);
  if (!user?.is_active) return;
  const payload = { ...row.payload, eventKey: row.event_key };
  const report = payload.report ? await require('./reports').weeklyPdf() : null;
  const messageId = require('./crypto').digest(user.id + ':' + row.event_key);
  if (row.channel === 'email') {
    await mail(user.email, payload.title, payload.body, {
      messageId: '<' + messageId + '@mcpro.local>',
      ...(report && { attachments: [{ filename: 'midland-weekly.pdf', content: report }] }),
    });
  } else if (row.channel === 'push' && user.push_notif) {
    await push(user, payload);
  } else if (row.channel === 'whatsapp' && user.wa_notif && user.consent_at && user.phone) {
    const response = await fetch(env.WHATSAPP_GATEWAY_URL, {
      method: 'POST', body: JSON.stringify({
        to: decrypt(user.phone), message: payload.title + '\n' + payload.body,
        ...(report && { document: { filename: 'midland-weekly.pdf', base64: report.toString('base64') } }),
      }),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.WHATSAPP_GATEWAY_TOKEN, 'Idempotency-Key': messageId },
      redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('WhatsApp HTTP ' + response.status);
  }
}
async function drain() {
  const claim = await db.transaction(async transaction => {
    const rows = await m.notification_deliveries.findAll({
      where: { status: ['queued', 'sending'], next_attempt_at: { [Op.lte]: new Date() } },
      order: [['next_attempt_at', 'ASC']], limit: 12, lock: true, skipLocked: true, transaction,
    });
    const lease = new Date(Date.now() + 5 * 60000);
    for (const row of rows) await row.update({ status: 'sending', next_attempt_at: lease, attempts: row.attempts + 1 }, { transaction });
    return rows;
  });
  await Promise.all(claim.map(async row => {
    try {
      await deliver(row);
      await row.update({ status: 'sent', sent_at: new Date(), last_error: null });
    } catch (error) {
      await row.update({
        status: row.attempts >= 8 ? 'failed' : 'queued',
        next_attempt_at: new Date(Date.now() + Math.min(3600, 15 * 2 ** (row.attempts - 1)) * 1000),
        last_error: String(error.code || error.name || 'DeliveryError').slice(0, 100),
      });
    }
  }));
}
module.exports = { channels, mail, notify, unitBuyers, projectStaff, drain };
