import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { generateKey, writeKey } from '../../src/core/keymgmt';
import { loadConfig } from '../../src/core/config';
import { loadEnvFile, linesToMap, parseEnvContent } from '../../src/core/envfile';
import { filterSharedKeys } from '../../src/core/schema';
import { resolveRemote } from '../../src/core/remote';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function createTmpDir(): { path: string; cleanup: () => void; write: (f: string, c: string) => string } {
  const path = mkdtempSync(join(tmpdir(), 'envsync-integration-'));
  return {
    path,
    cleanup: () => rmSync(path, { recursive: true, force: true }),
    write: (file, content) => {
      const full = join(path, file);
      writeFileSync(full, content, 'utf-8');
      return full;
    },
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('push → pull round-trip', () => {
  let tmp: ReturnType<typeof createTmpDir>;
  let key: Buffer;
  let keyPath: string;

  beforeEach(() => {
    tmp = createTmpDir();
    key = generateKey();
    keyPath = join(tmp.path, '.test-app.key');
    writeKey(keyPath, key, false);
  });

  afterEach(() => {
    tmp.cleanup();
  });

  it('encrypts on push and decrypts on pull with same content', () => {
    const envContent = `# Config\nAPI_URL=https://example.com\nPORT=3000\n`;
    const envPath = tmp.write('.env.shared', envContent);
    const remotePath = join(tmp.path, 'remote');
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: ${keyPath}
files:
  - path: ${envPath}
    schema:
      API_URL: {required: true, type: string, scope: shared}
      PORT: {required: true, type: int, scope: shared}
remote:
  type: file
  path: ${remotePath}
    `);

    const config = loadConfig(configPath);
    const remote = resolveRemote(config.remote);

    // Push
    const lines = loadEnvFile(envPath);
    const envMap = filterSharedKeys(linesToMap(lines), config.files[0]!.schema);
    const content = [...envMap.entries()].map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
    remote.push([{ path: envPath, content }], key, config.project, false);

    // Pull
    const pulled = remote.pull([envPath], key, config.project);
    expect(pulled).toHaveLength(1);

    const pulledMap = linesToMap(parseEnvContent(pulled[0]!.content));
    expect(pulledMap.get('API_URL')).toBe('https://example.com');
    expect(pulledMap.get('PORT')).toBe('3000');
  });

  it('excludes personal-scoped keys from push', () => {
    const envContent = `API_URL=https://example.com\nDEV_PORT=9000\n`;
    const envPath = tmp.write('.env.shared', envContent);
    const remotePath = join(tmp.path, 'remote');
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: ${keyPath}
files:
  - path: ${envPath}
    schema:
      API_URL: {required: true, type: string, scope: shared}
      DEV_PORT: {required: false, type: int, scope: personal}
remote:
  type: file
  path: ${remotePath}
    `);

    const config = loadConfig(configPath);
    const remote = resolveRemote(config.remote);

    const lines = loadEnvFile(envPath);
    const envMap = filterSharedKeys(linesToMap(lines), config.files[0]!.schema);
    const content = [...envMap.entries()].map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
    remote.push([{ path: envPath, content }], key, config.project, false);

    const pulled = remote.pull([envPath], key, config.project);
    const pulledMap = linesToMap(parseEnvContent(pulled[0]!.content));

    expect(pulledMap.has('API_URL')).toBe(true);
    expect(pulledMap.has('DEV_PORT')).toBe(false);
  });

  it('fails to decrypt with a wrong key', () => {
    const envContent = `API_URL=https://example.com\n`;
    const envPath = tmp.write('.env.shared', envContent);
    const remotePath = join(tmp.path, 'remote');
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: ${keyPath}
files:
  - path: ${envPath}
    schema:
      API_URL: {required: true, type: string, scope: shared}
remote:
  type: file
  path: ${remotePath}
    `);

    const config = loadConfig(configPath);
    const remote = resolveRemote(config.remote);

    remote.push([{ path: envPath, content: 'API_URL=https://example.com\n' }], key, config.project, false);

    const wrongKey = generateKey();
    expect(() => remote.pull([envPath], wrongKey, config.project)).toThrow();
  });
});
