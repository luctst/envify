import { readFileSync, existsSync, writeFileSync, copyFileSync } from 'fs';

// ─── Types ────────────────────────────────────────────────────────────────────

export type LineKind = 'assign' | 'comment' | 'blank';

export interface EnvLine {
  kind: LineKind;
  key?: string;
  value?: string;
  raw: string;
}

export type EnvDoc = EnvLine[];
export type EnvMap = Map<string, string>;

// ─── Parser ───────────────────────────────────────────────────────────────────

export function parseEnvContent(content: string): EnvDoc {
  const lines = content.split(/\r?\n/);
  const result: EnvDoc = [];

  for (const raw of lines) {
    const trimmed = raw.trim();

    if (trimmed === '') {
      result.push({ kind: 'blank', raw });
      continue;
    }

    if (trimmed.startsWith('#')) {
      result.push({ kind: 'comment', raw });
      continue;
    }

    const withoutExport = trimmed.replace(/^export\s+/, '');
    const eqIndex = withoutExport.indexOf('=');

    if (eqIndex === -1) {
      // Malformed: preserve as comment
      result.push({ kind: 'comment', raw });
      continue;
    }

    const key = withoutExport.slice(0, eqIndex).trim();
    const rawValue = withoutExport.slice(eqIndex + 1);
    const value = unquote(rawValue.trim());

    result.push({ kind: 'assign', key, value, raw });
  }

  return result;
}

export function loadEnvFile(filePath: string): EnvDoc {
  if (!existsSync(filePath)) {
    return [];
  }
  return parseEnvContent(readFileSync(filePath, 'utf-8'));
}

// ─── Map helpers ──────────────────────────────────────────────────────────────

export function linesToMap(lines: EnvDoc): EnvMap {
  const map: EnvMap = new Map();
  for (const line of lines) {
    if (line.kind === 'assign' && line.key !== undefined) {
      map.set(line.key, line.value ?? '');
    }
  }
  return map;
}

// ─── Merge ────────────────────────────────────────────────────────────────────

export function mergeIntoLines(lines: EnvDoc, updates: EnvMap): EnvDoc {
  const updated = new Set<string>();

  const result: EnvDoc = lines.map((line) => {
    if (line.kind !== 'assign' || line.key === undefined) {
      return line;
    }
    if (updates.has(line.key)) {
      const newValue = updates.get(line.key)!;
      updated.add(line.key);
      return {
        kind: 'assign',
        key: line.key,
        value: newValue,
        raw: formatAssignLine(line.key, newValue),
      };
    }
    return line;
  });

  const newKeys = [...updates.keys()].filter((k) => !updated.has(k));
  if (newKeys.length > 0) {
    result.push({ kind: 'blank', raw: '' });
    result.push({ kind: 'comment', raw: '# added by envsync' });
    for (const key of newKeys) {
      const value = updates.get(key)!;
      result.push({ kind: 'assign', key, value, raw: formatAssignLine(key, value) });
    }
  }

  return result;
}

// ─── Serializer ───────────────────────────────────────────────────────────────

export function linesToString(lines: EnvDoc): string {
  return lines.map((l) => l.raw).join('\n') + '\n';
}

export function saveEnvFile(filePath: string, lines: EnvDoc, dryRun = false): string {
  const content = linesToString(lines);

  if (dryRun) {
    return content;
  }

  if (existsSync(filePath)) {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    copyFileSync(filePath, `${filePath}.bak-${ts}`);
  }

  writeFileSync(filePath, content, { encoding: 'utf-8', mode: 0o600 });
  return content;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function unquote(val: string): string {
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    return val.slice(1, -1);
  }

  const hashIndex = val.indexOf('#');
  if (hashIndex !== -1) {
    return val.slice(0, hashIndex).trim();
  }

  return val;
}

function formatAssignLine(key: string, value: string): string {
  const needsQuotes = /[\s#"'\\]/.test(value);
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return needsQuotes ? `${key}="${escaped}"` : `${key}=${value}`;
}
