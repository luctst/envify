import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHmac,
  type CipherGCM,
  type DecipherGCM,
} from 'crypto';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EncryptedPayload {
  version: number;
  iv: string;
  ciphertext: string;
  authTag: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const ALGO = 'aes-256-gcm' as const;
const IV_LEN = 12;
const AUTH_TAG_LEN = 16;
const VERSION = 1;

// ─── Encrypt ──────────────────────────────────────────────────────────────────

export function encrypt(
  plaintext: Buffer,
  key: Buffer,
  associatedData = ''
): EncryptedPayload {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv, {
    authTagLength: AUTH_TAG_LEN,
  }) as CipherGCM;

  cipher.setAAD(Buffer.from(associatedData, 'utf-8'));

  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    version: VERSION,
    iv: iv.toString('hex'),
    ciphertext: encrypted.toString('hex'),
    authTag: authTag.toString('hex'),
  };
}

// ─── Decrypt ──────────────────────────────────────────────────────────────────

export function decrypt(
  payload: EncryptedPayload,
  key: Buffer,
  associatedData = ''
): Buffer {
  const iv = Buffer.from(payload.iv, 'hex');
  const ciphertext = Buffer.from(payload.ciphertext, 'hex');
  const authTag = Buffer.from(payload.authTag, 'hex');

  const decipher = createDecipheriv(ALGO, key, iv, {
    authTagLength: AUTH_TAG_LEN,
  }) as DecipherGCM;

  decipher.setAAD(Buffer.from(associatedData, 'utf-8'));
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

// ─── Fingerprint ──────────────────────────────────────────────────────────────

export function keyFingerprint(key: Buffer): string {
  const hmac = createHmac('sha256', key);
  hmac.update('envsync-key-v1');
  const digest = hmac.digest('hex');
  return `envsync:v1:${digest.slice(0, 10)}`;
}
