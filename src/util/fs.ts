import {
  existsSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  statSync,
  chmodSync,
  readdirSync,
} from 'fs';
import { join, dirname } from 'path';

// ─── Directory ────────────────────────────────────────────────────────────────

/**
 * Create a directory recursively if it doesn't exist.
 * Optionally enforce permissions on the created directory.
 */
export function ensureDir(dirPath: string, mode = 0o755): void {
  if (!existsSync(dirPath)) {
    mkdirSync(dirPath, { recursive: true, mode });
  }
}

/**
 * Ensure the parent directory of a file exists.
 */
export function ensureParentDir(filePath: string, mode = 0o755): void {
  ensureDir(dirname(filePath), mode);
}

// ─── Atomic write ─────────────────────────────────────────────────────────────

/**
 * Write a file atomically via a temp file + rename.
 * Prevents partial writes on crash.
 */
export function atomicWrite(filePath: string, content: string, mode = 0o644): void {
  ensureParentDir(filePath);
  const tmp = `${filePath}.tmp`;
  writeFileSync(tmp, content, { encoding: 'utf-8', mode });
  renameSync(tmp, filePath);
}

/**
 * Write a file atomically with strict permissions (e.g., key files, .env).
 */
export function atomicWriteSecure(filePath: string, content: string): void {
  atomicWrite(filePath, content, 0o600);
}

// ─── Permissions ─────────────────────────────────────────────────────────────

/**
 * Get the octal permission mode of a file.
 * Returns null on unsupported platforms (Windows).
 */
export function getFileMode(filePath: string): number | null {
  try {
    return statSync(filePath).mode & 0o777;
  } catch {
    return null;
  }
}

/**
 * Check if a file has the expected permissions.
 */
export function hasExpectedMode(filePath: string, expected: number): boolean {
  const mode = getFileMode(filePath);
  return mode !== null && mode === expected;
}

/**
 * Enforce a specific permission mode on a file.
 * Logs a warning if the file has wrong permissions and attempts to fix them.
 */
export function enforceFileMode(filePath: string, expected: number): void {
  const mode = getFileMode(filePath);
  if (mode === null) return; // unsupported platform

  if (mode !== expected) {
    console.warn(
      `Warning: ${filePath} has permissions ${mode.toString(8)}, expected ${expected.toString(8)}. Fixing...`
    );
    try {
      chmodSync(filePath, expected);
    } catch {
      console.warn(`Could not fix permissions on ${filePath}. Fix manually: chmod ${expected.toString(8)} "${filePath}"`);
    }
  }
}

// ─── File checks ─────────────────────────────────────────────────────────────

/**
 * Check if a path exists and is a regular file.
 */
export function isFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

/**
 * Check if a path exists and is a directory.
 */
export function isDir(dirPath: string): boolean {
  try {
    return statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * List files in a directory matching an optional extension filter.
 */
export function listFiles(dirPath: string, ext?: string): string[] {
  if (!isDir(dirPath)) return [];
  return readdirSync(dirPath)
    .filter((f) => (ext ? f.endsWith(ext) : true))
    .map((f) => join(dirPath, f));
}

// ─── Backup ───────────────────────────────────────────────────────────────────

/**
 * Create a timestamped backup of a file before overwriting.
 * e.g. .env -> .env.bak-2025-01-15T10-30-00-000Z
 */
export function backupFile(filePath: string): string | null {
  if (!existsSync(filePath)) return null;
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${filePath}.bak-${ts}`;
  const content = require('fs').readFileSync(filePath, 'utf-8') as string;
  writeFileSync(backupPath, content, { encoding: 'utf-8', mode: 0o600 });
  return backupPath;
}
