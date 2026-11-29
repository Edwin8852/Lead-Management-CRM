const mongoose = require('mongoose');
const crypto = require('crypto');

/**
 * Resolves and validates a 32-byte AES-256-GCM encryption key.
 * - Uses SMTP_ENCRYPTION_KEY if set (64 hex chars -> 32 raw bytes, or 32-byte raw string hashed/checked safely).
 * - Otherwise derives a 32-byte SHA-256 key from JWT_SECRET.
 * - Never falls back to a hardcoded secret in production.
 */
const getEncryptionKey = () => {
  const customKey = process.env.SMTP_ENCRYPTION_KEY;
  if (customKey && String(customKey).trim() !== '') {
    const trimmed = String(customKey).trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    const rawBuf = Buffer.from(trimmed, 'utf8');
    if (rawBuf.length === 32) {
      return rawBuf;
    }
    throw new Error(
      'Invalid SMTP_ENCRYPTION_KEY: must be a 64-character hex string (32 bytes) or 32-byte UTF-8 key'
    );
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || String(jwtSecret).trim() === '') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Missing encryption secret in production: set SMTP_ENCRYPTION_KEY (32 bytes / 64 hex chars) or JWT_SECRET'
      );
    }
    return crypto.createHash('sha256').update('lead_crm_dev_ephemeral_fallback').digest();
  }

  const derived = crypto.createHash('sha256').update(String(jwtSecret)).digest();
  if (derived.length !== 32) {
    throw new Error('AES-256-GCM requires a 32-byte encryption key');
  }
  return derived;
};

const encryptSecret = (plainText) => {
  if (!plainText) return '';
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${tag}:${encrypted}`;
};

const decryptSecret = (cipherText) => {
  if (!cipherText || !String(cipherText).includes(':')) return '';
  try {
    const parts = String(cipherText).split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    let decrypted = decipher.update(dataHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return '';
  }
};

const emailConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true
    },
    smtpHost: {
      type: String,
      trim: true,
      default: ''
    },
    smtpPort: {
      type: Number,
      default: 587
    },
    smtpUser: {
      type: String,
      trim: true,
      default: ''
    },
    smtpPassEncrypted: {
      type: String,
      default: '',
      select: false
    },
    senderName: {
      type: String,
      trim: true,
      default: 'Lead Management CRM'
    },
    senderEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: ''
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

emailConfigSchema.statics.encryptSecret = encryptSecret;
emailConfigSchema.statics.decryptSecret = decryptSecret;
emailConfigSchema.statics.getEncryptionKey = getEncryptionKey;

const EmailConfig = mongoose.model('EmailConfig', emailConfigSchema);

module.exports = {
  EmailConfig,
  encryptSecret,
  decryptSecret,
  getEncryptionKey
};
