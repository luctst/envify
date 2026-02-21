import { loadConfig } from '../core/config';
import { loadEnvFile, mergeIntoLines, saveEnvFile, parseEnvContent } from '../core/envfile';
import { loadKey, resolveKeyPath } from '../core/keymgmt';
import { resolveRemote } from '../core/remote';
import { log } from '../util/log';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PullOptions {
  config: string;
  strict: boolean;
  dryRun: boolean;
}

// ─── Command ──────────────────────────────────────────────────────────────────

export function cmdPull(options: PullOptions): void {
  try {
    const config = loadConfig(options.config);
    const keyPath = resolveKeyPath(config.project, config.keyfile);
    const key = loadKey(keyPath);
    const remote = resolveRemote(config.remote);

    if (options.dryRun) {
      log.warn('Dry run mode — no local files will be modified');
    }

    const filePaths = config.files.map((f) => f.path);
    const remoteFiles = remote.pull(filePaths, key, config.project);

    for (const { path: filePath, content: remoteContent } of remoteFiles) {
      const remoteLines = parseEnvContent(remoteContent);
      const remoteMap = new Map(
        remoteLines
          .filter((l) => l.kind === 'assign' && l.key !== undefined)
          .map((l) => [l.key!, l.value ?? ''])
      );

      // Load existing local lines (preserving comments/order)
      const localLines = loadEnvFile(filePath);

      let resultLines = mergeIntoLines(localLines, remoteMap);

      // Strict mode: remove local keys not present in remote
      if (options.strict) {
        resultLines = resultLines.filter((line) => {
          if (line.kind !== 'assign' || line.key === undefined) return true;
          return remoteMap.has(line.key);
        });
      }

      if (options.dryRun) {
        log.info(`Would update ${filePath}:`);
        for (const [k, v] of remoteMap.entries()) {
          log.info(`  ${k}=***`);
        }
        continue;
      }

      const backupPath = saveEnvFile(filePath, resultLines);
      log.success(`Updated ${filePath}`);

      if (backupPath) {
        log.info(`  Backup created`);
      }
    }

    log.success(`Pulled and decrypted ${remoteFiles.length} file(s) from remote`);
    process.exit(0);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}
