const crypto = require('crypto');

const ALGO = 'aes-256-gcm';
// Uses ENCRYPTION_KEY from .env (or derives a 32-byte key from JWT_SECRET)
const SECRET = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || 'bussync_aes_master_secret_2026';
const KEY = crypto.createHash('sha256').update(SECRET).digest();

function encrypt(text) {
  if (text === undefined || text === null || text === '') return text;
  const str = String(text);
  // Avoid double-encrypting already encrypted strings (iv:tag:cipher)
  if (/^[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/i.test(str)) return str;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decrypt(text) {
  if (text === undefined || text === null || text === '') return text;
  const str = String(text);
  const parts = str.split(':');
  if (parts.length !== 3 || parts[0].length !== 24 || parts[1].length !== 32) return str;

  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv(ALGO, KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return str;
  }
}

module.exports = { encrypt, decrypt };
