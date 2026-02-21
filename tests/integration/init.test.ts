import { mkdtempSync, rmSync, existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { generateKey, writeKey, loadKey, normalizeProjectName } from '../../src/core/keymgmt';
import { keyFingerprint } from '../../src/core/crypto';

function createTmpDir(): { path: string; cleanup: () => void } {
  const path = mkdtempSync(join(tmpdir(), 'envsync-init-'));
  return {
    path,
    cleanup: () => rmSync(path, { recursive: true, force: true }),
  };
}

describe('init: key generation and writing', () => {
  let tmp: ReturnType<typeof createTmpDir>;

  beforeEach(() => { tmp = createTmpDir(); });
  afterEach(() => { tmp.cleanup(); });

  it('generates a random key and writes it as hex', () => {
    const key = generateKey();
    const keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key, false);

    expect(existsSync(keyPath)).toBe(true);
    const raw = readFileSync(keyPath, 'utf-8').trim();
    expect(raw).toMatch(/^[0-9a-f]{64}$/);
  });

  it('loaded key matches original key', () => {
    const key = generateKey();
    const keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key, false);
    const loaded = loadKey(keyPath);
    expect(loaded).toEqual(key);
  });

  it('fingerprint is stable across write/load', () => {
    const key = generateKey();
    const keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key, false);
    const loaded = loadKey(keyPath);
    expect(keyFingerprint(key)).toBe(keyFingerprint(loaded));
  });

  it('refuses to overwrite without force', () => {
    const key = generateKey();
    const keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key, false);
    expect(() => writeKey(keyPath, generateKey(), false)).toThrow(/already exists/);
  });

  it('overwrites with force=true', () => {
    const key1 = generateKey();
    const key2 = generateKey();
    const keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key1, false);
    writeKey(keyPath, key2, true);
    expect(loadKey(keyPath)).toEqual(key2);
  });

  it('normalizes project name to safe filename', () => {
    expect(normalizeProjectName('My App!!')).toBe('my-app');
    expect(normalizeProjectName('ticket-app')).toBe('ticket-app');
    expect(normalizeProjectName('  spaces  ')).toBe('spaces');
  });
});
