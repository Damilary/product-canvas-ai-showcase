/**
 * Product Canvas AI - Deterministic Naming Engine
 *
 * Separates AI-driven semantic attribute suggestions from deterministic,
 * user-controlled filename generation.
 */

export type NamingCasing = 'kebab-case' | 'snake_case' | 'PascalCase' | 'camelCase' | 'Title Case';

export interface NamingTokens {
  brand?: string;
  product?: string;
  color?: string;
  material?: string;
  sku?: string;
  date?: string;
  index?: string | number;
  originalName?: string;
  extension?: string;
  [key: string]: string | number | undefined;
}

export interface BatchNamingItem {
  id: string;
  rawBaseName: string;
  extension: string;
}

/**
 * Sanitizes a string for filesystem and web safety across Windows, macOS, and Linux.
 * Removes illegal characters, collapses consecutive delimiters, and trims whitespace.
 */
export function sanitizeFilenamePart(part: string): string {
  if (!part) return '';
  return part
    // Replace characters illegal in Windows/UNIX/Web: / \ ? % * : | " < > # & { } $ ! ' = @ + ` ~ ^ [ ] ;
    .replace(/[/\\?%*:|"<>#&{}\\$!'=@+`~^[\];]/g, '')
    // Normalize accented characters to ASCII equivalents
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Collapse whitespace to single space
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Applies deterministic casing transforms to a text string.
 */
export function applyCasing(text: string, casing: NamingCasing): string {
  const sanitized = sanitizeFilenamePart(text);
  if (!sanitized) return '';

  // Split into individual alphanumeric words
  const words = sanitized
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .filter(Boolean);

  if (words.length === 0) return '';

  switch (casing) {
    case 'kebab-case':
      return words.map((w) => w.toLowerCase()).join('-');

    case 'snake_case':
      return words.map((w) => w.toLowerCase()).join('_');

    case 'PascalCase':
      return words
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join('');

    case 'camelCase':
      return words
        .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
        .join('');

    case 'Title Case':
      return words
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

    default:
      return sanitized;
  }
}

/**
 * Parses and formats a template string containing bracketed tokens (e.g. "[Brand]-[Product]-[Index]").
 * Missing tokens are gracefully omitted.
 */
export function formatTemplate(
  template: string,
  tokens: NamingTokens,
  casing: NamingCasing = 'kebab-case'
): string {
  if (!template || !template.trim()) {
    return 'product';
  }

  // Replace each known bracketed token: [TokenName]
  let result = template.replace(/\[([a-zA-Z0-9_-]+)\]/g, (match, tokenKey) => {
    const lowerKey = tokenKey.toLowerCase();

    // Find matching token case-insensitively
    const foundKey = Object.keys(tokens).find((k) => k.toLowerCase() === lowerKey);
    if (foundKey && tokens[foundKey] !== undefined) {
      const val = String(tokens[foundKey]).trim();
      return val ? sanitizeFilenamePart(val) : '';
    }
    return '';
  });

  // Clean up dangling or doubled delimiters caused by empty tokens
  result = result
    .replace(/[-_]{2,}/g, '-')
    .replace(/^[-_\s]+|[-_\s]+$/g, '');

  if (!result) {
    result = 'product';
  }

  // Apply target casing
  return applyCasing(result, casing);
}

/**
 * Resolves naming collisions across a batch list in O(N) time.
 * Appends zero-padded counters (-01, -02, etc.) to any colliding filenames.
 */
export function resolveBatchFilenames(
  items: BatchNamingItem[],
  delimiter: '-' | '_' = '-'
): Map<string, string> {
  const resolved = new Map<string, string>();
  const nameFrequencies = new Map<string, number>();

  // Pass 1: Count raw name collisions
  for (const item of items) {
    const cleanExt = item.extension.startsWith('.') ? item.extension.slice(1) : item.extension;
    const fullKey = `${item.rawBaseName}.${cleanExt}`;
    nameFrequencies.set(fullKey, (nameFrequencies.get(fullKey) || 0) + 1);
  }

  // Pass 2: Allocate unique indexed filenames for collisions
  const currentCounters = new Map<string, number>();
  for (const item of items) {
    const cleanExt = item.extension.startsWith('.') ? item.extension.slice(1) : item.extension;
    const fullKey = `${item.rawBaseName}.${cleanExt}`;
    const collisionCount = nameFrequencies.get(fullKey) || 1;

    if (collisionCount > 1) {
      const currentIdx = (currentCounters.get(fullKey) || 0) + 1;
      currentCounters.set(fullKey, currentIdx);
      const paddedIndex = String(currentIdx).padStart(2, '0');
      resolved.set(item.id, `${item.rawBaseName}${delimiter}${paddedIndex}.${cleanExt}`);
    } else {
      resolved.set(item.id, fullKey);
    }
  }

  return resolved;
}
