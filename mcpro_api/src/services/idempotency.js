const { randomUUID } = require('node:crypto');
const { UniqueConstraintError } = require('sequelize');
const { db, models: m } = require('../models');
const { z, ensure } = require('./http');
const { digest } = require('./crypto');

const offlineKey = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9_:.\-]+$/);

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}

async function idempotent(actorId, key, type, data, operation) {
  if (!key) return { ...await db.transaction(operation), replayed: false };
  const hash = digest(JSON.stringify(stable(data)));
  const where = { actor_id: actorId, client_offline_id: key };
  const prior = async () => {
    const existing = await m.offline_operations.findOne({ where });
    if (!existing) return null;
    ensure(existing.operation_type === type && existing.request_hash === hash, 409, 'clientOfflineId sudah dipakai untuk operasi lain.');
    return { ...existing.result_json, replayed: true };
  };
  const existing = await prior();
  if (existing) return existing;
  try {
    return await db.transaction(async transaction => {
      const record = await m.offline_operations.create({
        ...where, operation_type: type, request_hash: hash, entity_id: randomUUID(),
      }, { transaction });
      const result = await operation(transaction);
      await record.update({ entity_id: result.entityId, result_json: result }, { transaction });
      return { ...result, replayed: false };
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const result = await prior();
      if (result) return result;
    }
    throw error;
  }
}

module.exports = { idempotent, offlineKey };
