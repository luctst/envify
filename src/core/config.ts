import { readFileSync, existsSync } from 'fs';
import yaml from 'js-yaml';

// ─── Types ────────────────────────────────────────────────────────────────────

export type SchemaType = 'string' | 'int' | 'bool' | 'enum';
export type SchemaScope = 'shared' | 'personal';

export interface SchemaEntry {
  required: boolean;
  type: SchemaType;
  allowed: string[] | null;
  default: string | null;
  scope: SchemaScope;
  secret: boolean;
}

export interface EnvFileConfig {
  path: string;
  schema: Record<string, SchemaEntry>;
}

export interface RemoteConfig {
  type: 'file';
  path: string;
}

export interface Config {
  project: string;
  keyfile: string;
  files: EnvFileConfig[];
  remote: RemoteConfig;
}

// ─── Loader ───────────────────────────────────────────────────────────────────

export function loadConfig(configPath = '.envsync.yml'): Config {
  if (!existsSync(configPath)) {
    throw new Error(`Config file not found: ${configPath}\nRun: envsync init`);
  }

  const raw = readFileSync(configPath, 'utf-8');
  const parsed = yaml.load(raw) as Record<string, unknown>;

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Invalid config file: ${configPath}`);
  }

  assertString(parsed, 'project');
  assertArray(parsed, 'files');
  assertObject(parsed, 'remote');

  return {
    project: parsed['project'] as string,
    keyfile: (parsed['keyfile'] as string | undefined) ?? 'auto',
    files: (parsed['files'] as unknown[]).map(normalizeFileConfig),
    remote: normalizeRemoteConfig(parsed['remote'] as Record<string, unknown>),
  };
}

// ─── Normalizers ──────────────────────────────────────────────────────────────

function normalizeFileConfig(raw: unknown): EnvFileConfig {
  const f = raw as Record<string, unknown>;

  if (!f['path'] || typeof f['path'] !== 'string') {
    throw new Error(`File config entry is missing "path" field`);
  }

  const schema: Record<string, SchemaEntry> = {};
  const rawSchema = (f['schema'] ?? {}) as Record<string, Record<string, unknown>>;

  for (const [key, entry] of Object.entries(rawSchema)) {
    schema[key] = normalizeSchemaEntry(key, entry);
  }

  return { path: f['path'], schema };
}

function normalizeSchemaEntry(key: string, e: Record<string, unknown>): SchemaEntry {
  const type = (e['type'] as SchemaType | undefined) ?? 'string';
  const validTypes: SchemaType[] = ['string', 'int', 'bool', 'enum'];

  if (!validTypes.includes(type)) {
    throw new Error(`Schema entry "${key}" has invalid type: "${type}"`);
  }

  if (type === 'enum' && !Array.isArray(e['allowed'])) {
    throw new Error(`Schema entry "${key}" of type "enum" must have an "allowed" array`);
  }

  return {
    required: (e['required'] as boolean | undefined) ?? false,
    type,
    allowed: (e['allowed'] as string[] | null | undefined) ?? null,
    default: (e['default'] as string | null | undefined) ?? null,
    scope: (e['scope'] as SchemaScope | undefined) ?? 'shared',
    secret: (e['secret'] as boolean | undefined) ?? false,
  };
}

function normalizeRemoteConfig(r: Record<string, unknown>): RemoteConfig {
  if (r['type'] !== 'file') {
    throw new Error(`Unsupported remote type: "${String(r['type'])}". Supported: file`);
  }

  if (!r['path'] || typeof r['path'] !== 'string') {
    throw new Error(`Remote config is missing "path" field`);
  }

  return { type: 'file', path: r['path'] };
}

// ─── Assertions ───────────────────────────────────────────────────────────────

function assertString(obj: Record<string, unknown>, key: string): void {
  if (!obj[key] || typeof obj[key] !== 'string') {
    throw new Error(`Config missing required field: "${key}"`);
  }
}

function assertArray(obj: Record<string, unknown>, key: string): void {
  if (!Array.isArray(obj[key]) || (obj[key] as unknown[]).length === 0) {
    throw new Error(`Config missing required field: "${key}" (must be a non-empty array)`);
  }
}

function assertObject(obj: Record<string, unknown>, key: string): void {
  if (!obj[key] || typeof obj[key] !== 'object' || Array.isArray(obj[key])) {
    throw new Error(`Config missing required field: "${key}"`);
  }
}
