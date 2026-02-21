import { randomBytes } from 'crypto';
import { encrypt, decrypt, keyFingerprint } from '../../src/core/crypto';

describe('encrypt / decrypt', () => {
  const key = randomBytes(32);
  const ad = 'test-project:.env';
  const plaintext = Buffer.from('API_KEY=secret\nPORT=3000\n', 'utf-8');

  it('round-trips plaintext correctly', () => {
    const payload = encrypt(plaintext, key, ad);
    const result = decrypt(payload, key, ad);
    expect(result.toString('utf-8')).toBe(plaintext.toString('utf-8'));
  });

  it('produces different ciphertext each call (random IV)', () => {
    const a = encrypt(plaintext, key, ad);
    const b = encrypt(plaintext, key, ad);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('fails with a wrong key', () => {
    const payload = encrypt(plaintext, key, ad);
    expect(() => decrypt(payload, randomBytes(32), ad)).toThrow();
  });

  it('fails with tampered ciphertext', () => {
    const payload = encrypt(plaintext, key, ad);
    payload.ciphertext = payload.ciphertext.replace(/.$/, 'f');
    expect(() => decrypt(payload, key, ad)).toThrow();
  });

  it('fails with wrong associated data', () => {
    const payload = encrypt(plaintext, key, ad);
    expect(() => decrypt(payload, key, 'other-project:.env')).toThrow();
  });
});

describe('keyFingerprint', () => {
  it('returns a stable fingerprint for the same key', () => {
    const key = randomBytes(32);
    expect(keyFingerprint(key)).toBe(keyFingerprint(key));
  });

  it('returns different fingerprints for different keys', () => {
    expect(keyFingerprint(randomBytes(32))).not.toBe(keyFingerprint(randomBytes(32)));
  });

  it('matches format envsync:v1:<10 hex chars>', () => {
    expect(keyFingerprint(randomBytes(32))).toMatch(/^envsync:v1:[0-9a-f]{10}$/);
  });
});
