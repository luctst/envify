import chalk from 'chalk';

// ─── Types ────────────────────────────────────────────────────────────────────

export enum LogLevel {
  SILENT = 0,
  ERROR = 1,
  WARN = 2,
  INFO = 3,
  DEBUG = 4,
}

// ─── State ────────────────────────────────────────────────────────────────────

let currentLevel: LogLevel = LogLevel.INFO;

export function setLogLevel(level: LogLevel): void {
  currentLevel = level;
}

// ─── Logger ───────────────────────────────────────────────────────────────────

export const log = {
  success: (msg: string): void => {
    if (currentLevel >= LogLevel.INFO) console.log(`${chalk.green('✔')} ${msg}`);
  },
  info: (msg: string): void => {
    if (currentLevel >= LogLevel.INFO) console.log(`${chalk.blue('ℹ')} ${msg}`);
  },
  warn: (msg: string): void => {
    if (currentLevel >= LogLevel.WARN) console.warn(`${chalk.yellow('⚠')} ${msg}`);
  },
  error: (msg: string): void => {
    if (currentLevel >= LogLevel.ERROR) console.error(`${chalk.red('✖')} ${msg}`);
  },
  diff: {
    added: (msg: string): void => console.log(chalk.green(`+ ${msg}`)),
    removed: (msg: string): void => console.log(chalk.red(`- ${msg}`)),
    changed: (msg: string, from: string, to: string, redact: boolean): void =>
      console.log(
        chalk.yellow(
          `~ ${msg}: ${redact ? '[redacted]' : from} → ${redact ? '[redacted]' : to}`
        )
      ),
    ok: (msg: string): void => console.log(chalk.gray(`  ${msg}`)),
  },
  redact: (value: string, shouldRedact: boolean): string =>
    shouldRedact ? '[redacted]' : value,
};
