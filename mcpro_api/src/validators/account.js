const { z } = require('../services/http');

const email = z.email().max(254).trim().toLowerCase();

const phone = z.string().trim().regex(/^(?:\+?[0-9][0-9 ()-]{6,29})?$/);

module.exports = { email, phone };
