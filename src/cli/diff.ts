import { loadConfig } from '../core/config';
import { loadEnvFile, linesToMap } from '../core/envfile';
import { filterSharedKeys } from '../core/schema';
import { computeDiff, formatDiffEntry } from '../core/diff';
import { loadKey, resolveKeyPath } from '../core/keymgmt';
import { resolveRemote } from '../core/remote';
import { log } from '../util/log';
import chalk from 'chalk';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DiffOptions {
  config: string;
  redact: boolean;
}

// ─── Command ──────────────────────────────────────────────────────────────────

export function cmdDiff(options: DiffOptions): void {
  try {
    const config = loadConfig(options.config);
    const keyPath = resolveKeyPath(config.project, config.keyfile);
    const key = loadKey(keyPath);
    const remote = resolveRemote(config.remote);
    let anyChanges = false;

    for (const fileConfig of config.files) {
      log.info(`Diffing ${fileConfig.path}...`);

      // Local
      const localLines = loadEnvFile(fileConfig.path);
      const localMap = filterSharedKeys(linesToMap(localLines), fileConfig.schema);

      // Remote
      const remoteMap = remote.readMap(fileConfig.path, key, config.project);
      if (!remoteMap) {
        log.warn(`  No remote data found for ${fileConfig.path}. Run envsync push first.`);
        continue;
      }

      const { entries, hasChanges } = computeDiff(localMap, remoteMap, fileConfig.schema);

      if (!hasChanges) {
        log.success(`  ${fileConfig.path} — in sync with remote`);
        continue;
      }

      anyChanges = true;
      console.log('');

      for (const entry of entries) {
        const formatted = formatDiffEntry(entry, options.redact);
        switch (entry.kind) {
          case 'added':
            console.log(chalk.green(formatted));
            break;
          case 'removed':
            console.log(chalk.red(formatted));
            break;
          case 'changed':
            console.log(chalk.yellow(formatted));
            break;
          case 'unchanged':
            console.log(chalk.gray(formatted));
            break;
        }
      }
    }

    console.log('');
    if (anyChanges) {
      log.warn('Local and remote are out of sync.');
      process.exit(3);
    }

    log.success('Local and remote are in sync.');
    process.exit(0);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}
