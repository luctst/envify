import type { EnvMap } from './envfile';
import type { SchemaEntry } from './config';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DiffKind = 'added' | 'removed' | 'changed' | 'unchanged';

export interface DiffEntry {
  kind: DiffKind;
  key: string;
  localValue: string | null;
  remoteValue: string | null;
  secret: boolean;
}

export interface DiffResult {
  entries: DiffEntry[];
  hasChanges: boolean;
}

// ─── Diff ─────────────────────────────────────────────────────────────────────

/**
 * Compute the diff between a local env map and a remote env map.
 * Only operates on shared-scoped keys from the schema.
 * Personal keys are excluded from the diff.
 *
 * @param local   Local env key-value map
 * @param remote  Remote env key-value map
 * @param schema  Schema to determine secret and scope flags
 */
export function computeDiff(
  local: EnvMap,
  remote: EnvMap,
  schema: Record<string, SchemaEntry>
): DiffResult {
  const allKeys = new Set([...local.keys(), ...remote.keys()]);
  const entries: DiffEntry[] = [];

  for (const key of allKeys) {
    const entry = schema[key];

    // Skip personal-scoped keys entirely
    if (entry?.scope === 'personal') continue;

    const localValue = local.get(key) ?? null;
    const remoteValue = remote.get(key) ?? null;
    const secret = entry?.secret ?? false;

    let kind: DiffKind;

    if (localValue !== null && remoteValue === null) {
      kind = 'added';
    } else if (localValue === null && remoteValue !== null) {
      kind = 'removed';
    } else if (localValue !== remoteValue) {
      kind = 'changed';
    } else {
      kind = 'unchanged';
    }

    entries.push({ kind, key, localValue, remoteValue, secret });
  }

  // Sort: changes first, then alphabetical
  entries.sort((a, b) => {
    const order: Record<DiffKind, number> = { added: 0, removed: 1, changed: 2, unchanged: 3 };
    const diff = order[a.kind] - order[b.kind];
    return diff !== 0 ? diff : a.key.localeCompare(b.key);
  });

  return {
    entries,
    hasChanges: entries.some((e) => e.kind !== 'unchanged'),
  };
}

/**
 * Format a DiffEntry for display.
 * Redacts values for secret keys unless explicitly disabled.
 */
export function formatDiffEntry(entry: DiffEntry, redact: boolean): string {
  const redactVal = (v: string | null): string => {
    if (v === null) return '(none)';
    return redact && entry.secret ? '[redacted]' : v;
  };

  switch (entry.kind) {
    case 'added':
      return `+ ${entry.key}=${redactVal(entry.localValue)}`;
    case 'removed':
      return `- ${entry.key}=${redactVal(entry.remoteValue)}`;
    case 'changed':
      return `~ ${entry.key}: ${redactVal(entry.remoteValue)} → ${redactVal(entry.localValue)}`;
    case 'unchanged':
      return `  ${entry.key}`;
  }
}
