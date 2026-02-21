import {
  parseEnvContent,
  linesToMap,
  mergeIntoLines,
  linesToString,
  type EnvMap,
} from '../../src/core/envfile';

describe('parseEnvContent', () => {
  it('parses simple key=value', () => {
    const lines = parseEnvContent('FOO=bar\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ kind: 'assign', key: 'FOO', value: 'bar' });
  });

  it('parses double-quoted values', () => {
    const lines = parseEnvContent('FOO="hello world"\n');
    expect(lines[0]).toMatchObject({ kind: 'assign', key: 'FOO', value: 'hello world' });
  });

  it('parses single-quoted values', () => {
    const lines = parseEnvContent("FOO='hello world'\n");
    expect(lines[0]).toMatchObject({ kind: 'assign', key: 'FOO', value: 'hello world' });
  });

  it('preserves comment lines', () => {
    const lines = parseEnvContent('# comment\nFOO=bar\n');
    expect(lines[0]?.kind).toBe('comment');
    expect(lines[1]?.kind).toBe('assign');
  });

  it('preserves blank lines', () => {
    const lines = parseEnvContent('FOO=bar\n\nBAR=baz\n');
    expect(lines[1]?.kind).toBe('blank');
  });

  it('strips inline comments for unquoted values', () => {
    const lines = parseEnvContent('PORT=3000 # dev port\n');
    expect(lines[0]?.value).toBe('3000');
  });

  it('handles export prefix', () => {
    const lines = parseEnvContent('export API_KEY=secret\n');
    expect(lines[0]).toMatchObject({ kind: 'assign', key: 'API_KEY', value: 'secret' });
  });

  it('handles empty value', () => {
    const lines = parseEnvContent('FOO=\n');
    expect(lines[0]).toMatchObject({ kind: 'assign', key: 'FOO', value: '' });
  });

  it('handles CRLF line endings', () => {
    const lines = parseEnvContent('FOO=bar\r\nBAR=baz\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]?.value).toBe('bar');
    expect(lines[1]?.value).toBe('baz');
  });

  it('treats malformed lines as comments', () => {
    const lines = parseEnvContent('NOT_VALID\n');
    expect(lines[0]?.kind).toBe('comment');
  });
});

describe('linesToMap', () => {
  it('builds a map from assign lines only', () => {
    const lines = parseEnvContent('# comment\nA=1\nB=2\n');
    const map = linesToMap(lines);
    expect(map.get('A')).toBe('1');
    expect(map.get('B')).toBe('2');
    expect(map.size).toBe(2);
  });

  it('last duplicate key wins', () => {
    const lines = parseEnvContent('A=first\nA=second\n');
    const map = linesToMap(lines);
    expect(map.get('A')).toBe('second');
  });
});

describe('mergeIntoLines', () => {
  it('updates existing key preserving comments', () => {
    const lines = parseEnvContent('# My config\nFOO=bar\n');
    const updates: EnvMap = new Map([['FOO', 'baz']]);
    const result = mergeIntoLines(lines, updates);
    expect(result[0]?.kind).toBe('comment');
    expect(result[1]).toMatchObject({ kind: 'assign', key: 'FOO', value: 'baz' });
  });

  it('appends new keys at the end with a comment', () => {
    const lines = parseEnvContent('FOO=bar\n');
    const updates: EnvMap = new Map([['NEW_KEY', 'new_val']]);
    const result = mergeIntoLines(lines, updates);
    const last = result[result.length - 1];
    expect(last).toMatchObject({ kind: 'assign', key: 'NEW_KEY', value: 'new_val' });
    const addedComment = result.find((l) => l.raw === '# added by envsync');
    expect(addedComment).toBeDefined();
  });

  it('does not touch unrelated keys', () => {
    const lines = parseEnvContent('A=1\nB=2\n');
    const updates: EnvMap = new Map([['A', '99']]);
    const result = mergeIntoLines(lines, updates);
    expect(result.find((l) => l.key === 'B')?.value).toBe('2');
  });

  it('handles empty updates gracefully', () => {
    const lines = parseEnvContent('FOO=bar\n');
    const result = mergeIntoLines(lines, new Map());
    expect(result).toHaveLength(lines.length);
  });
});

describe('linesToString', () => {
  it('reconstructs the original content structure', () => {
    const content = '# comment\nFOO=bar\n\nBAR=baz\n';
    const lines = parseEnvContent(content);
    const out = linesToString(lines);
    expect(out).toContain('FOO=bar');
    expect(out).toContain('# comment');
    expect(out).toContain('BAR=baz');
  });
});
