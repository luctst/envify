import { readFileSync, existsSync } from 'fs';
import { loadConfig } from '../core/config';
import { loadEnvFile, linesToMap, linesToString } from '../core/envfile';
import { validateSchema, filterSharedKeys } from '../core/schema';
import { loadKey, resolveKeyPath } from '../core/keymgmt';
import { resolveRemote } from '../core/remote';
import { log } from '../util/log';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PushOptions {
  config: string;
  dryRun: boolean;
}

// ─── Command ──────────────────────────────────────────────────────────────────

export function cmdPush(options: PushOptions): void {
  try {
    const config = loadConfig(options.config);
    const keyPath = resolveKeyPath(config.project, config.keyfile);
    const key = loadKey(keyPath);
    const remote = resolveRemote(config.remote);

    if (options.dryRun) {
      log.warn('Dry run mode — no files will be written to remote');
    }

    // Validate all files first before touching remote
    let hasErrors = false;
    for (const fileConfig of config.files) {
      if (!existsSync(fileConfig.path)) {
        log.error(`File not found: ${fileConfig.path}`);
        hasErrors = true;
        continue;
      }

      const lines = loadEnvFile(fileConfig.path);
      const envMap = linesToMap(lines);
      const { errors } = validateSchema(envMap, fileConfig.schema);

      if (errors.length > 0) {
        log.error(`Validation failed for ${fileConfig.path}:`);
        for (const err of errors) {
          log.error(`  ${err.message}`);
        }
        hasErrors = true;
      }
    }

    if (hasErrors) {
      log.error('Fix validation errors before pushing. Run envsync check for details.');
      process.exit(2);
    }

    // Build file bundles with only shared keys
    const fileBundles = config.files.map((fileConfig) => {
      const lines = loadEnvFile(fileConfig.path);
      const envMap = filterSharedKeys(linesToMap(lines), fileConfig.schema);

      // Rebuild content from filtered map (shared keys only)
      const filteredContent = [...envMap.entries()]
        .map(([k, v]) => `${k}=${v}`)
        .join('\n') + '\n';

      return { path: fileConfig.path, content: filteredContent };
    });

    // Push to remote
    remote.push(fileBundles, key, config.project, options.dryRun);

    if (options.dryRun) {
      log.success('Dry run complete — the following files would be pushed:');
      for (const f of fileBundles) {
        log.info(`  ${f.path}`);
      }
    } else {
      log.success(`Encrypted and pushed ${fileBundles.length} file(s) to remote`);
      log.info(`Remote: ${config.remote.path}`);
    }

    process.exit(0);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}
