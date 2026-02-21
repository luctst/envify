import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { loadConfig } from '../../src/core/config';

describe('loadConfig', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'envsync-config-'));
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  const write = (file: string, content: string): string => {
    const p = join(tmpDir, file);
    writeFileSync(p, content, 'utf-8');
    return p;
  };

  it('loads a valid config file', () => {
    const p = write('envsync.yml', `
project: test-app
keyfile: auto
files:
  - path: .env.shared
    schema:
      PORT: {required: true, type: int, default: 3000, scope: shared}
remote:
  type: file
  path: .envsync-remote
    `);
    const config = loadConfig(p);
    expect(config.project).toBe('test-app');
    expect(config.files).toHaveLength(1);
    expect(config.files[0]?.schema['PORT']?.required).toBe(true);
  });

  it('throws if file does not exist', () => {
    expect(() => loadConfig(join(tmpDir, 'missing.yml'))).toThrow(/not found/);
  });

  it('throws if project field is missing', () => {
    const p = write('bad.yml', `
files:
  - path: .env
    schema: {}
remote:
  type: file
  path: .remote
    `);
    expect(() => loadConfig(p)).toThrow(/project/);
  });

  it('throws if files array is missing', () => {
    const p = write('bad.yml', `
project: test-app
remote:
  type: file
  path: .remote
    `);
    expect(() => loadConfig(p)).toThrow(/files/);
  });

  it('throws on unsupported remote type', () => {
    const p = write('bad.yml', `
project: test-app
files:
  - path: .env
    schema: {}
remote:
  type: s3
  path: .remote
    `);
    expect(() => loadConfig(p)).toThrow(/Unsupported remote type/);
  });

  it('throws on enum schema entry without allowed array', () => {
    const p = write('bad.yml', `
project: test-app
files:
  - path: .env
    schema:
      NODE_ENV: {required: true, type: enum}
remote:
  type: file
  path: .remote
    `);
    expect(() => loadConfig(p)).toThrow(/allowed/);
  });

  it('applies schema defaults correctly', () => {
    const p = write('envsync.yml', `
project: test-app
files:
  - path: .env
    schema:
      API_KEY: {required: false, type: string}
remote:
  type: file
  path: .remote
    `);
    const config = loadConfig(p);
    const entry = config.files[0]?.schema['API_KEY'];
    expect(entry?.scope).toBe('shared');
    expect(entry?.secret).toBe(false);
    expect(entry?.allowed).toBeNull();
    expect(entry?.default).toBeNull();
  });
});
