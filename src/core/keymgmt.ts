import { homedir } from 'os';
import { join } from 'path';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, statSync } from 'fs';
import { randomBytes } from 'crypto';
import { keyFingerprint } from './crypto';

// ─── Constants ────────────────────────────────────────────────────────────────

const ENVIFY_DIR = join(homedir(), '.envify');
const KEY_LEN = 32;

// ─── Path resolution ─────────────────────────────────────────────────────────

export function normalizeProjectName(project: string): string {
  return project
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '-')
    .slice(0, 64);
}

export function resolveKeyPath(project: string, override: string | null = null): string {
  if (process.env['ENVSYNC_KEYFILE']) {
    return process.env['ENVSYNC_KEYFILE'];
  }
  if (override && override !== 'auto') {
    return override;
  }
  return join(ENVIFY_DIR, `.${normalizeProjectName(project)}.key`);
}

// ─── Load ─────────────────────────────────────────────────────────────────────

export function loadKey(keyPath: string): Buffer {
  if (!existsSync(keyPath)) {
    throw new Error(
      `Key file not found: ${keyPath}\nRun: envsync init --stdin-key --project <name>`
    );
  }

  enforcePermissions(keyPath);

  const raw = readFileSync(keyPath, 'utf-8').trim();
  return parseKey(raw);
}

// ─── Parse ────────────────────────────────────────────────────────────────────

export function parseKey(input: string | Buffer): Buffer {
  if (Buffer.isBuffer(input)) {
    if (input.length !== KEY_LEN) {
      throw new Error(`Key must be exactly ${KEY_LEN} bytes, got ${input.length}`);
    }
    return input;
  }

  const s = input.trim();

  // Hex: exactly 64 lowercase or uppercase hex chars
  if (/^[0-9a-fA-F]{64}$/.test(s)) {
    return Buffer.from(s, 'hex');
  }

  // Base64: decodes to 32 bytes
  if (/^[A-Za-z0-9+/]{43}=?$/.test(s)) {
    const buf = Buffer.from(s, 'base64');
    if (buf.length !== KEY_LEN) {
      throw new Error(`Base64 key decoded to ${buf.length} bytes, expected ${KEY_LEN}`);
    }
    return buf;
  }

  throw new Error(
    `Invalid key format. Expected 64 hex chars or base64 (32 bytes). Got: "${s.slice(0, 10)}..."`
  );
}

// ─── Generate ─────────────────────────────────────────────────────────────────

export function generateKey(): Buffer {
  return randomBytes(KEY_LEN);
}

// ─── Write ────────────────────────────────────────────────────────────────────

export function writeKey(keyPath: string, key: Buffer, force = false): void {
  if (existsSync(keyPath) && !force) {
    throw new Error(`Key file already exists: ${keyPath}\nUse --force to overwrite.`);
  }

  const isDefaultDir = keyPath.startsWith(ENVIFY_DIR);
  if (isDefaultDir && !existsSync(ENVIFY_DIR)) {
    mkdirSync(ENVIFY_DIR, { recursive: true, mode: 0o700 });
  }

  writeFileSync(keyPath, key.toString('hex') + '\n', {
    encoding: 'utf-8',
    mode: 0o600,
  });
  chmodSync(keyPath, 0o600);
}

// ─── Permissions ──────────────────────────────────────────────────────────────

export function enforcePermissions(keyPath: string): void {
  try {
    const stat = statSync(keyPath);
    const mode = stat.mode & 0o777;
    if (mode !== 0o600) {
      console.warn(
        `Warning: key file ${keyPath} has permissions ${mode.toString(8)}, expected 600.\n` +
          `Fix with: chmod 600 "${keyPath}"`
      );
    }
  } catch {
    // Windows or unsupported: skip silently
  }
}

// ─── Fingerprint ──────────────────────────────────────────────────────────────

export function getFingerprint(project: string, keyFileOverride: string | null = null): string {
  const keyPath = resolveKeyPath(project, keyFileOverride);
  const key = loadKey(keyPath);
  return keyFingerprint(key);
}
