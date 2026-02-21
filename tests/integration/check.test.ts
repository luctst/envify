import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { loadConfig } from '../../src/core/config';
import { loadEnvFile, linesToMap } from '../../src/core/envfile';
import { validateSchema } from '../../src/core/schema';

function createTmpDir(): { path: string; cleanup: () => void; write: (f: string, c: string) => string } {
  const path = mkdtempSync(join(tmpdir(), 'envsync-check-'));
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

describe('check integration', () => {
  let tmp: ReturnType<typeof createTmpDir>;

  beforeEach(() => { tmp = createTmpDir(); });
  afterEach(() => { tmp.cleanup(); });

  it('passes with a fully valid .env', () => {
    const envPath = tmp.write('.env.shared', `
PORT=3000
NODE_ENV=development
API_URL=https://example.com
    `.trim());
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: auto
files:
  - path: ${envPath}
    schema:
      PORT:     {required: true, type: int, scope: shared}
      NODE_ENV: {required: true, type: enum, allowed: [development, test, production], scope: shared}
      API_URL:  {required: true, type: string, scope: shared}
remote:
  type: file
  path: ${join(tmp.path, 'remote')}
    `);

    const config = loadConfig(configPath);
    const fileConfig = config.files[0]!;
    const envMap = linesToMap(loadEnvFile(fileConfig.path));
    const { errors } = validateSchema(envMap, fileConfig.schema);
    expect(errors).toHaveLength(0);
  });

  it('reports missing required keys', () => {
    const envPath = tmp.write('.env.shared', `PORT=3000\n`);
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: auto
files:
  - path: ${envPath}
    schema:
      PORT:    {required: true, type: int, scope: shared}
      API_URL: {required: true, type: string, scope: shared}
remote:
  type: file
  path: ${join(tmp.path, 'remote')}
    `);

    const config = loadConfig(configPath);
    const fileConfig = config.files[0]!;
    const envMap = linesToMap(loadEnvFile(fileConfig.path));
    const { errors } = validateSchema(envMap, fileConfig.schema);
    expect(errors.some((e) => e.key === 'API_URL' && e.kind === 'missing')).toBe(true);
  });

  it('reports invalid type errors', () => {
    const envPath = tmp.write('.env.shared', `PORT=not-a-number\nAPI_URL=https://x.com\n`);
    const configPath = tmp.write('envsync.yml', `
project: test-app
keyfile: auto
files:
  - path: ${envPath}
    schema:
      PORT:    {required: true, type: int, scope: shared}
      API_URL: {required: true, type: string, scope: shared}
remote:
  type: file
  path: ${join(tmp.path, 'remote')}
    `);

    const config = loadConfig(configPath);
    const fileConfig = config.files[0]!;
    const envMap = linesToMap(loadEnvFile(fileConfig.path));
    const { errors } = validateSchema(envMap, fileConfig.schema);
    expect(errors.some((e) => e.key === 'PORT' && e.kind === 'type')).toBe(true);
  });
});
