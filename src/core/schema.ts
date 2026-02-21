import type { SchemaEntry } from './config';
import type { EnvMap } from './envfile';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ValidationErrorKind = 'missing' | 'type' | 'enum' | 'unknown';

export interface ValidationError {
  kind: ValidationErrorKind;
  key: string;
  message: string;
}

export interface ValidationResult {
  errors: ValidationError[];
  warnings: ValidationError[];
}

// ─── Validator ────────────────────────────────────────────────────────────────

export function validateSchema(
  envMap: EnvMap,
  schema: Record<string, SchemaEntry>
): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];

  for (const [key, entry] of Object.entries(schema)) {
    const value = envMap.get(key);

    if (value === undefined) {
      if (entry.required) {
        const hint = entry.default !== null ? ` (default: ${entry.default})` : '';
        errors.push({
          kind: 'missing',
          key,
          message: `Required key "${key}" is missing${hint}`,
        });
      }
      continue;
    }

    const typeError = checkType(key, value, entry);
    if (typeError) {
      errors.push(typeError);
    }

    if (entry.type === 'enum' && Array.isArray(entry.allowed)) {
      if (!entry.allowed.includes(value)) {
        errors.push({
          kind: 'enum',
          key,
          message: `Key "${key}" value "${value}" is not one of [${entry.allowed.join(', ')}]`,
        });
      }
    }
  }

  // Warn on unknown keys
  for (const key of envMap.keys()) {
    if (!schema[key]) {
      warnings.push({
        kind: 'unknown',
        key,
        message: `Key "${key}" is not defined in schema`,
      });
    }
  }

  return { errors, warnings };
}

// ─── Scope filter ─────────────────────────────────────────────────────────────

export function filterSharedKeys(
  envMap: EnvMap,
  schema: Record<string, SchemaEntry>
): EnvMap {
  const out: EnvMap = new Map();
  for (const [key, value] of envMap.entries()) {
    const entry = schema[key];
    if (!entry || entry.scope === 'shared') {
      out.set(key, value);
    }
  }
  return out;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function checkType(
  key: string,
  value: string,
  entry: SchemaEntry
): ValidationError | null {
  switch (entry.type) {
    case 'int':
      if (!/^-?\d+$/.test(value)) {
        return {
          kind: 'type',
          key,
          message: `Key "${key}" expected integer, got "${value}"`,
        };
      }
      break;
    case 'bool':
      if (!['true', 'false', '1', '0', 'yes', 'no'].includes(value.toLowerCase())) {
        return {
          kind: 'type',
          key,
          message: `Key "${key}" expected boolean (true/false/1/0/yes/no), got "${value}"`,
        };
      }
      break;
    case 'string':
    case 'enum':
      break;
  }
  return null;
}
