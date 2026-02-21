import { computeDiff, formatDiffEntry } from '../../src/core/diff';
import type { SchemaEntry } from '../../src/core/config';
import type { EnvMap } from '../../src/core/envfile';

const schema: Record<string, SchemaEntry> = {
  API_URL: { required: true, type: 'string', scope: 'shared', secret: false, allowed: null, default: null },
  API_KEY: { required: true, type: 'string', scope: 'shared', secret: true, allowed: null, default: null },
  PORT: { required: true, type: 'int', scope: 'shared', secret: false, allowed: null, default: '3000' },
  DEV_PORT: { required: false, type: 'int', scope: 'personal', secret: false, allowed: null, default: null },
};

describe('computeDiff', () => {
  it('returns unchanged for identical maps', () => {
    const map: EnvMap = new Map([
      ['API_URL', 'https://example.com'],
      ['PORT', '3000'],
    ]);
    const { entries, hasChanges } = computeDiff(map, map, schema);
    expect(hasChanges).toBe(false);
    expect(entries.every((e) => e.kind === 'unchanged')).toBe(true);
  });

  it('detects added key (local has, remote does not)', () => {
    const local: EnvMap = new Map([['API_URL', 'https://example.com'], ['PORT', '3000']]);
    const remote: EnvMap = new Map([['API_URL', 'https://example.com']]);
    const { entries } = computeDiff(local, remote, schema);
    expect(entries.find((e) => e.key === 'PORT')?.kind).toBe('added');
  });

  it('detects removed key (remote has, local does not)', () => {
    const local: EnvMap = new Map([['API_URL', 'https://example.com']]);
    const remote: EnvMap = new Map([['API_URL', 'https://example.com'], ['PORT', '3000']]);
    const { entries } = computeDiff(local, remote, schema);
    expect(entries.find((e) => e.key === 'PORT')?.kind).toBe('removed');
  });

  it('detects changed value', () => {
    const local: EnvMap = new Map([['API_URL', 'https://new.com']]);
    const remote: EnvMap = new Map([['API_URL', 'https://old.com']]);
    const { entries } = computeDiff(local, remote, schema);
    expect(entries.find((e) => e.key === 'API_URL')?.kind).toBe('changed');
  });

  it('excludes personal-scoped keys from diff', () => {
    const local: EnvMap = new Map([['DEV_PORT', '9000']]);
    const remote: EnvMap = new Map();
    const { entries } = computeDiff(local, remote, schema);
    expect(entries.find((e) => e.key === 'DEV_PORT')).toBeUndefined();
  });

  it('marks secret keys correctly', () => {
    const local: EnvMap = new Map([['API_KEY', 'new-secret']]);
    const remote: EnvMap = new Map([['API_KEY', 'old-secret']]);
    const { entries } = computeDiff(local, remote, schema);
    const entry = entries.find((e) => e.key === 'API_KEY');
    expect(entry?.secret).toBe(true);
  });

  it('sorts: added, removed, changed, unchanged', () => {
    const local: EnvMap = new Map([
      ['API_URL', 'changed-url'],
      ['PORT', '3000'],
    ]);
    const remote: EnvMap = new Map([
      ['API_URL', 'old-url'],
      ['API_KEY', 'secret'],
    ]);
    const { entries } = computeDiff(local, remote, schema);
    const kinds = entries.map((e) => e.kind);
    const addedIdx = kinds.indexOf('added');
    const removedIdx = kinds.indexOf('removed');
    const changedIdx = kinds.indexOf('changed');
    expect(addedIdx).toBeLessThan(removedIdx);
    expect(removedIdx).toBeLessThan(changedIdx);
  });
});

describe('formatDiffEntry', () => {
  it('formats added entry', () => {
    const out = formatDiffEntry(
      { kind: 'added', key: 'PORT', localValue: '3000', remoteValue: null, secret: false },
      false
    );
    expect(out).toBe('+ PORT=3000');
  });

  it('formats removed entry', () => {
    const out = formatDiffEntry(
      { kind: 'removed', key: 'PORT', localValue: null, remoteValue: '3000', secret: false },
      false
    );
    expect(out).toBe('- PORT=3000');
  });

  it('formats changed entry', () => {
    const out = formatDiffEntry(
      { kind: 'changed', key: 'API_URL', localValue: 'new', remoteValue: 'old', secret: false },
      false
    );
    expect(out).toBe('~ API_URL: old → new');
  });

  it('redacts secret values when redact=true', () => {
    const out = formatDiffEntry(
      { kind: 'changed', key: 'API_KEY', localValue: 'new-secret', remoteValue: 'old-secret', secret: true },
      true
    );
    expect(out).not.toContain('new-secret');
    expect(out).not.toContain('old-secret');
    expect(out).toContain('[redacted]');
  });

  it('does not redact secret values when redact=false', () => {
    const out = formatDiffEntry(
      { kind: 'added', key: 'API_KEY', localValue: 'my-secret', remoteValue: null, secret: true },
      false
    );
    expect(out).toContain('my-secret');
  });
});
