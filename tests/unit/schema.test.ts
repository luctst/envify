import { validateSchema, filterSharedKeys } from '../../src/core/schema';
import type { SchemaEntry } from '../../src/core/config';

const schema: Record<string, SchemaEntry> = {
  API_URL: { required: true, type: 'string', scope: 'shared', secret: false, allowed: null, default: null },
  PORT: { required: true, type: 'int', scope: 'shared', secret: false, allowed: null, default: '3000' },
  NODE_ENV: {
    required: true,
    type: 'enum',
    allowed: ['development', 'test', 'production'],
    scope: 'shared',
    secret: false,
    default: null,
  },
  DEBUG: { required: false, type: 'bool', scope: 'personal', secret: false, allowed: null, default: null },
};

describe('validateSchema', () => {
  const validMap = new Map([
    ['API_URL', 'https://example.com'],
    ['PORT', '3000'],
    ['NODE_ENV', 'development'],
  ]);

  it('passes a valid env map', () => {
    const { errors } = validateSchema(validMap, schema);
    expect(errors).toHaveLength(0);
  });

  it('errors on missing required key', () => {
    const map = new Map([['PORT', '3000']]);
    const { errors } = validateSchema(map, schema);
    expect(errors.some((e) => e.kind === 'missing' && e.key === 'API_URL')).toBe(true);
  });

  it('errors on invalid int', () => {
    const map = new Map([...validMap, ['PORT', 'abc']]);
    const { errors } = validateSchema(map, schema);
    expect(errors.some((e) => e.kind === 'type' && e.key === 'PORT')).toBe(true);
  });

  it('errors on invalid enum value', () => {
    const map = new Map([...validMap, ['NODE_ENV', 'staging']]);
    const { errors } = validateSchema(map, schema);
    expect(errors.some((e) => e.kind === 'enum' && e.key === 'NODE_ENV')).toBe(true);
  });

  it('warns on unknown keys', () => {
    const map = new Map([...validMap, ['MYSTERY_KEY', 'x']]);
    const { warnings } = validateSchema(map, schema);
    expect(warnings.some((w) => w.kind === 'unknown' && w.key === 'MYSTERY_KEY')).toBe(true);
  });

  it('includes default hint in missing key message', () => {
    const map = new Map([['API_URL', 'https://example.com'], ['NODE_ENV', 'development']]);
    const { errors } = validateSchema(map, schema);
    const portError = errors.find((e) => e.key === 'PORT');
    expect(portError?.message).toContain('default: 3000');
  });
});

describe('filterSharedKeys', () => {
  it('excludes personal-scoped keys', () => {
    const map = new Map([['API_URL', 'https://example.com'], ['DEBUG', 'true']]);
    const filtered = filterSharedKeys(map, schema);
    expect(filtered.has('API_URL')).toBe(true);
    expect(filtered.has('DEBUG')).toBe(false);
  });

  it('includes keys not in schema (pass-through)', () => {
    const map = new Map([['UNKNOWN', 'val']]);
    const filtered = filterSharedKeys(map, schema);
    expect(filtered.has('UNKNOWN')).toBe(true);
  });
});
