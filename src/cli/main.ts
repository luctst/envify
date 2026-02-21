import { Command } from 'commander';
import { cmdInit } from './init';
import { cmdCheck } from './check';
import { cmdDiff } from './diff';
import { cmdPush } from './push';
import { cmdPull } from './pull';
import { cmdKeyFingerprint, cmdDoctor } from './key';

export function run(argv: string[]): void {
  const program = new Command();

  program
    .name('envsync')
    .description('Keep .env files in sync and validated across your team')
    .version('0.1.0');

  // ── init ────────────────────────────────────────────────────────────────────
  program
    .command('init')
    .description('Scaffold .envsync.yml and generate or import an encryption key')
    .option('--project <name>', 'Project name')
    .option('--key <hex|base64>', 'Provide key inline — not recommended (may leak in shell history)')
    .option('--stdin-key', 'Read key from stdin (preferred)')
    .option('--key-file <path>', 'Read key from a file')
    .option('--force', 'Overwrite existing key or config')
    .action(cmdInit);

  // ── check ────────────────────────────────────────────────────────────────────
  program
    .command('check')
    .description('Validate local .env files against the schema')
    .option('--config <path>', 'Path to .envsync.yml', '.envsync.yml')
    .option('--redact', 'Hide secret values in output', false)
    .action(cmdCheck);

  // ── diff ─────────────────────────────────────────────────────────────────────
  program
    .command('diff')
    .description('Compare local .env to the remote version')
    .option('--config <path>', 'Path to .envsync.yml', '.envsync.yml')
    .option('--redact', 'Hide secret values in output', false)
    .action(cmdDiff);

  // ── push ─────────────────────────────────────────────────────────────────────
  program
    .command('push')
    .description('Validate, encrypt, and push .env files to the remote store')
    .option('--config <path>', 'Path to .envsync.yml', '.envsync.yml')
    .option('--dry-run', 'Preview what would be pushed without writing', false)
    .action(cmdPush);

  // ── pull ─────────────────────────────────────────────────────────────────────
  program
    .command('pull')
    .description('Pull and decrypt .env files from the remote store')
    .option('--config <path>', 'Path to .envsync.yml', '.envsync.yml')
    .option('--strict', 'Remove local keys not present in remote', false)
    .option('--dry-run', 'Preview what would change without writing', false)
    .action(cmdPull);

  // ── key ──────────────────────────────────────────────────────────────────────
  const keyCmd = program
    .command('key')
    .description('Key management utilities');

  keyCmd
    .command('fingerprint')
    .description('Print the fingerprint of the current project key')
    .option('--project <name>', 'Project name')
    .option('--key-file <path>', 'Explicit key file path')
    .action(cmdKeyFingerprint);

  // ── doctor ───────────────────────────────────────────────────────────────────
  program
    .command('doctor')
    .description('Check environment, key file permissions, and remote connectivity')
    .option('--config <path>', 'Path to .envsync.yml', '.envsync.yml')
    .action(cmdDoctor);

  program.exitOverride();

  try {
    program.parse(argv);
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code !== 'commander.helpDisplayed' && e.code !== 'commander.version') {
      console.error(e.message);
      process.exit(1);
    }
  }
}
