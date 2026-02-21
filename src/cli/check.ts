import { loadConfig } from '../core/config';
import { loadEnvFile, linesToMap } from '../core/envfile';
import { validateSchema } from '../core/schema';
import { log } from '../util/log';
import { redactValue } from '../util/str';

// ─── Types ────────────────────────────────────────────────────────────────────

interface CheckOptions {
  config: string;
  redact: boolean;
}

// ─── Command ──────────────────────────────────────────────────────────────────

export function cmdCheck(options: CheckOptions): void {
  try {
    const config = loadConfig(options.config);
    let totalErrors = 0;
    let totalWarnings = 0;

    for (const fileConfig of config.files) {
      log.info(`Checking ${fileConfig.path}...`);

      const lines = loadEnvFile(fileConfig.path);
      const envMap = linesToMap(lines);
      const { errors, warnings } = validateSchema(envMap, fileConfig.schema);

      // Print errors
      for (const err of errors) {
        const schemaEntry = fileConfig.schema[err.key];
        const isSecret = schemaEntry?.secret ?? false;

        switch (err.kind) {
          case 'missing':
            log.error(`  ${err.message}`);
            break;
          case 'type':
          case 'enum': {
            const val = envMap.get(err.key) ?? '';
            log.error(`  ${err.message} (got: ${redactValue(val, options.redact && isSecret)})`);
            break;
          }
          default:
            log.error(`  ${err.message}`);
        }
      }

      // Print warnings
      for (const warn of warnings) {
        log.warn(`  ${warn.message}`);
      }

      if (errors.length === 0 && warnings.length === 0) {
        log.success(`  ${fileConfig.path} — all variables are valid`);
      }

      totalErrors += errors.length;
      totalWarnings += warnings.length;
    }

    console.log('');

    if (totalErrors > 0) {
      log.error(`${totalErrors} error(s) found. Fix them before pushing.`);
      process.exit(2);
    }

    if (totalWarnings > 0) {
      log.warn(`${totalWarnings} warning(s) found.`);
    }

    log.success('All checks passed');
    process.exit(0);
  } catch (err) {
    log.error((err as Error).message);
    process.exit(1);
  }
}
