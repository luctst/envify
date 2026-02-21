import { existsSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import * as readline from 'readline';
import yaml from 'js-yaml';
import { generateKey, writeKey, resolveKeyPath, parseKey } from '../core/keymgmt';
import { keyFingerprint } from '../core/crypto';
import { ensureDir } from '../util/fs';
import { parseStdinBuffer } from '../util/str';
import { log } from '../util/log';

// ─── Types ────────────────────────────────────────────────────────────────────

interface InitOptions {
  project?: string;
  key?: string;
  stdinKey?: boolean;
  keyFile?: string;
  force?: boolean;
}

// ─── Command ──────────────────────────────────────────────────────────────────

export async function cmdInit(options: InitOptions): Promise<void> {
  try {
    const project = await resolveProject(options.project);
    const key = await resolveKey(options);
    const keyPath = resolveKeyPath(project, null);

    // Write key file
    writeKey(keyPath, key, options.force ?? false);
    log.success(`Wrote key to ${keyPath} (0600)`);
    log.success(`Fingerprint: ${keyFingerprint(key)}`);

    if (options.key) {
      log.warn('--key can leak via shell history and process lists. Prefer --stdin-key next time.');
    }

    // Scaffold .envsync.yml if it doesn't exist
    const configPath = resolve('.envsync.yml');
    if (!existsSync(configPath) || options.force) {
      writeConfigScaffold(configPath, project);
      log.success(`Created ${configPath}`);
    } else {
      log.info(`.envsync.yml already exists, skipping. Use --force to overwrite.`);
    }

    log.info(`Next steps:`);
    log.info(`  1. Edit .envsync.yml to define your schema`);
    log.info(`  2. Run: envsync check`);
    log.info(`  3. Run: envsync push`);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function resolveProject(projectFlag?: string): Promise<string> {
  if (projectFlag) return projectFlag;

  // Try to read from existing .envsync.yml
  if (existsSync('.envsync.yml')) {
    try {
      const raw = require('fs').readFileSync('.envsync.yml', 'utf-8') as string;
      const parsed = yaml.load(raw) as Record<string, unknown>;
      if (parsed?.['project'] && typeof parsed['project'] === 'string') {
        return parsed['project'];
      }
    } catch {
      // ignore, fall through to prompt
    }
  }

  return promptInput('Project name: ');
}

async function resolveKey(options: InitOptions): Promise<Buffer> {
  // Priority: --stdin-key > --key-file > --key > generate
  if (options.stdinKey) {
    const raw = await readStdin();
    const parsed = parseKey(parseStdinBuffer(raw));
    log.success('Key read from stdin');
    return parsed;
  }

  if (options.keyFile) {
    const content = require('fs').readFileSync(options.keyFile, 'utf-8') as string;
    const parsed = parseKey(content.trim());
    log.success(`Key read from ${options.keyFile}`);
    return parsed;
  }

  if (options.key) {
    const parsed = parseKey(options.key);
    log.success('Key parsed from --key flag');
    return parsed;
  }

  const key = generateKey();
  log.success('Generated new random key');
  return key;
}

function writeConfigScaffold(configPath: string, project: string): void {
  const scaffold = {
    project,
    keyfile: 'auto',
    files: [
      {
        path: '.env.shared',
        schema: {
          PORT: { required: true, type: 'int', default: 3000, scope: 'shared' },
          NODE_ENV: {
            required: true,
            type: 'enum',
            allowed: ['development', 'test', 'production'],
            scope: 'shared',
          },
          API_URL: { required: true, type: 'string', scope: 'shared' },
        },
      },
    ],
    remote: {
      type: 'file',
      path: '.envsync-remote',
    },
  };

  writeFileSync(configPath, yaml.dump(scaffold, { indent: 2 }), 'utf-8');
}

function readStdin(): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

function promptInput(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}
