import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  parseKey,
  generateKey,
  writeKey,
  loadKey,
  normalizeProjectName,
  resolveKeyPath,
} from '../../src/core/keymgmt';

describe('parseKey', () => {
  it('parses a valid 64-char hex string', () => {
    const key = generateKey();
    const hex = key.toString('hex');
    const parsed = parseKey(hex);
    expect(parsed).toEqual(key);
  });

  it('parses a valid base64 string', () => {
    const key = generateKey();
    const b64 = key.toString('base64');
    const parsed = parseKey(b64);
    expect(parsed).toEqual(key);
  });

  it('parses a raw 32-byte Buffer', () => {
    const key = generateKey();
    const parsed = parseKey(key);
    expect(parsed).toEqual(key);
  });

  it('throws on invalid hex length', () => {
    expect(() => parseKey('abcd1234')).toThrow();
  });

  it('throws on wrong byte length after base64 decode', () => {
    const shortKey = Buffer.alloc(16);
    expect(() => parseKey(shortKey.toString('base64'))).toThrow();
  });

  it('throws on garbage string', () => {
    expect(() => parseKey('not-a-key-at-all')).toThrow();
  });
});

describe('generateKey', () => {
  it('generates a 32-byte Buffer', () => {
    const key = generateKey();
    expect(key.length).toBe(32);
  });

  it('generates unique keys each time', () => {
    const a = generateKey();
    const b = generateKey();
    expect(a.equals(b)).toBe(false);
  });
});

describe('normalizeProjectName', () => {
  it('lowercases and replaces special chars', () => {
    expect(normalizeProjectName('My Cool App!')).toBe('my-cool-app-');
  });

  it('collapses multiple dashes', () => {
    expect(normalizeProjectName('a--b---c')).toBe('a-b-c');
  });

  it('trims leading and trailing dashes', () => {
    expect(normalizeProjectName('-hello-')).toBe('hello');
  });

  it('truncates to 64 chars', () => {
    const long = 'a'.repeat(100);
    expect(normalizeProjectName(long).length).toBeLessThanOrEqual(64);
  });
});

describe('writeKey / loadKey', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'envsync-keymgmt-'));
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('writes and loads back the same key', () => {
    const key = generateKey();
    const keyPath = join(tmpDir, '.test-project.key');
    writeKey(keyPath, key, false);
    const loaded = loadKey(keyPath);
    expect(loaded).toEqual(key);
  });

  it('throws if key file already exists without force', () => {
    const key = generateKey();
    const keyPath = join(tmpDir, '.test.key');
    writeKey(keyPath, key, false);
    expect(() => writeKey(keyPath, generateKey(), false)).toThrow(/already exists/);
  });

  it('overwrites with --force', () => {
    const keyPath = join(tmpDir, '.test.key');
    const key1 = generateKey();
    const key2 = generateKey();
    writeKey(keyPath, key1, false);
    writeKey(keyPath, key2, true);
    expect(loadKey(keyPath)).toEqual(key2);
  });

  it('throws when loading a non-existent file', () => {
    expect(() => loadKey(join(tmpDir, '.missing.key'))).toThrow(/not found/);
  });
});

describe('resolveKeyPath', () => {
  it('uses ENVSYNC_KEYFILE env var when set', () => {
    process.env['ENVSYNC_KEYFILE'] = '/custom/path.key';
    expect(resolveKeyPath('my-project')).toBe('/custom/path.key');
    delete process.env['ENVSYNC_KEYFILE'];
  });

  it('uses override path when provided and not "auto"', () => {
    expect(resolveKeyPath('my-project', '/explicit/path.key')).toBe('/explicit/path.key');
  });

  it('falls back to ~/.envify/.<project>.key', () => {
    const path = resolveKeyPath('my-project', 'auto');
    expect(path).toContain('.envify');
    expect(path).toContain('.my-project.key');
  });
});
