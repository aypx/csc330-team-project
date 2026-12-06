'use strict';

// PostgreSQL NUMERIC(12, 2): at most 10 whole digits and 2 decimal digits.
function parseMoney(value, { allowZero = false } = {}) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^(?:\d{1,10}(?:\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const cents = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  if (!allowZero && cents === 0) return null;
  return cents / 100;
}

function validateIncome(body = {}) {
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const amount = parseMoney(body.amount);
  return description && description.length <= 100 && amount !== null
    ? { description, amount } : null;
}

function validateSignup(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const valid = name.length > 0 && name.length <= 80 && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && password.length >= 8 && password.length <= 128;
  return { name, email, password, valid };
}

function validEntryId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647;
}

// Sum integer cents to avoid typical floating-point addition errors.
function totalIncome(entries) {
  return entries.reduce((cents, entry) => cents + Math.round(Number(entry.amount) * 100), 0) / 100;
}

module.exports = { parseMoney, validateIncome, validateSignup, validEntryId, totalIncome };
