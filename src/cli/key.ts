import { loadConfig } from '../core/config';
import { getFingerprint, resolveKeyPath, loadKey } from '../core/keymgmt';
import { enforceFileMode, isFile } from '../util/fs';
import { log } from '../util/log';

// ─── Types ────────────────────────────────────────────────────────────────────

interface KeyFingerprintOptions {
  project?: string;
  keyFile?: string;
}

interface DoctorOptions {
  config: string;
}

// ─── Commands ─────────────────────────────────────────────────────────────────

export function cmdKeyFingerprint(options: KeyFingerprintOptions): void {
  try {
    const project = resolveProject(options.project);
    const fingerprint = getFingerprint(project, options.keyFile ?? null);
    console.log(fingerprint);
    process.exit(0);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}

export function cmdDoctor(options: DoctorOptions): void {
  try {
    const config = loadConfig(options.config);
    const keyPath = resolveKeyPath(config.project, config.keyfile);
    let healthy = true;

    log.info('Running diagnostics...\n');

    // Key file checks
    if (!isFile(keyPath)) {
      log.error(`Key file not found: ${keyPath}`);
      log.info(`  Fix: envsync init --stdin-key --project ${config.project}`);
      healthy = false;
    } else {
      log.success(`Key file found: ${keyPath}`);
      enforceFileMode(keyPath, 0o600);

      try {
        const key = loadKey(keyPath);
        const { keyFingerprint } = require('../core/crypto') as typeof import('../core/crypto');
        log.success(`Key fingerprint: ${keyFingerprint(key)}`);
      } catch {
        log.error(`Key file exists but could not be loaded. It may be corrupt.`);
        healthy = false;
      }
    }

    // .env file checks
    for (const fileConfig of config.files) {
      if (!isFile(fileConfig.path)) {
        log.warn(`Env file not found: ${fileConfig.path} (will be created on pull)`);
      } else {
        log.success(`Env file found: ${fileConfig.path}`);
        enforceFileMode(fileConfig.path, 0o600);
      }
    }

    // Remote check
    const { resolveRemote } = require('../core/remote') as typeof import('../core/remote');
    try {
      resolveRemote(config.remote);
      log.success(`Remote type "${config.remote.type}" is supported`);
    } catch (err) {
      log.error(`Remote error: ${(err as Error).message}`);
      healthy = false;
    }

    console.log('');
    if (healthy) {
      log.success('All checks passed');
      process.exit(0);
    } else {
      log.error('Some checks failed. Fix the issues above and re-run envsync doctor.');
      process.exit(1);
    }
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function resolveProject(projectFlag?: string): string {
  if (projectFlag) return projectFlag;

  try {
    const { loadConfig } = require('../core/config') as typeof import('../core/config');
    const config = loadConfig('.envsync.yml');
    return config.project;
  } catch {
    throw new Error(
      'Could not resolve project name. Pass --project or run from a directory with .envsync.yml'
    );
  }
}
