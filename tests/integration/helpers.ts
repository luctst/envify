import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { join, tmpdir } from 'path';

export interface TmpDir {
  path: string;
  cleanup: () => void;
  write: (file: string, content: string) => string;
}

export function createTmpDir(): TmpDir {
  const path = mkdtempSync(join(tmpdir(), 'envsync-test-'));
  return {
    path,
    cleanup: () => rmSync(path, { recursive: true, force: true }),
    write: (file: string, content: string): string => {
      const full = join(path, file);
      writeFileSync(full, content, 'utf-8');
      return full;
    },
  };
}

export const SAMPLE_ENV = `# App config
PORT=3000
NODE_ENV=development
API_URL=https://example.com
`;

export const SAMPLE_CONFIG = (envPath: string, remotePath: string): string => `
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
  path: ${remotePath}
`.trim();
