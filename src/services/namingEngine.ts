import {
  NamingConfig,
  NamingTemplateVariables,
  ExportBatchItemInput,
  CasingStyle,
  ExportFormat
} from '../types/export';

export const DEFAULT_NAMING_CONFIG: NamingConfig = {
  brandName: '',
  template: '[Brand]-[Product]-[Date]-[Counter]',
  casing: 'kebab-case',
  spaceReplacement: '-',
  sanitizeSpecialChars: true,
  collisionStrategy: 'number_suffix',
  counterPadding: 2,
};

/**
 * Sanitizes unsafe filename characters and normalizes spaces/delimiters.
 */
export function sanitizeFilename(str: string, spaceReplacement: '-' | '_' | '' = '-'): string {
  if (!str) return '';
  // Remove illegal filesystem characters: / \ ? % * : | " < >
  let clean = str.replace(/[/\\?%*:|"<>]/g, '');
  // Replace multiple spaces or tabs with single space
  clean = clean.replace(/\s+/g, ' ').trim();
  if (spaceReplacement) {
    clean = clean.replace(/\s+/g, spaceReplacement);
  }
  return clean;
}

/**
 * Converts a string to the specified CasingStyle.
 */
export function applyCasing(str: string, casing: CasingStyle, spaceReplacement: '-' | '_' | '' = '-'): string {
  if (!str || casing === 'none') return str;

  // Split on non-alphanumeric chars or spaces
  const words = str
    .replace(/([a-z])([A-Z])/g, '$1 $2') // split camelCase
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return '';

  switch (casing) {
    case 'kebab-case':
      return words.map(w => w.toLowerCase()).join('-');
    case 'snake_case':
      return words.map(w => w.toLowerCase()).join('_');
    case 'camelCase':
      return words.map((w, i) => i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    case 'PascalCase':
      return words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    case 'lowercase':
      return words.map(w => w.toLowerCase()).join(spaceReplacement || ' ');
    case 'UPPERCASE':
      return words.map(w => w.toUpperCase()).join(spaceReplacement || ' ');
    default:
      return str;
  }
}

/**
 * Normalizes extension string to standard file extension without leading dot.
 */
export function formatExtension(format: ExportFormat): string {
  if (format === 'jpeg') return 'jpg';
  return format;
}

/**
 * Resolves naming template for a single item.
 */
export function generateFilenameForItem(
  item: ExportBatchItemInput,
  index: number,
  config: NamingConfig,
  format: ExportFormat = 'png'
): string {
  const ext = formatExtension(format);
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, ''); // YYYYMMDD
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, ''); // HHMMSS
  const counterVal = String(index + 1).padStart(config.counterPadding || 2, '0');

  const rawOriginalName = (item.originalName || 'image').replace(/\.[^/.]+$/, '');
  const productVal = item.customName || item.aiSuggestedName || rawOriginalName;

  const vars: NamingTemplateVariables = {
    Brand: config.brandName || '',
    Product: productVal,
    Category: item.variables?.Category || '',
    Color: item.variables?.Color || '',
    Date: dateStr,
    Time: timeStr,
    Counter: counterVal,
    OriginalName: rawOriginalName,
    Extension: ext,
    Width: item.variables?.Width,
    Height: item.variables?.Height,
    Resolution: item.variables?.Resolution || '',
  };

  // If template ends with .[Extension] or [Extension], strip that part from template so we handle extension separately
  let templatePattern = config.template;
  templatePattern = templatePattern.replace(/\.?\[Extension\]$/i, '');

  let result = templatePattern;

  // Replace variable tokens like [Brand], [Product], etc.
  Object.entries(vars).forEach(([key, val]) => {
    if (key === 'Extension') return;
    const token = `[${key}]`;
    const strVal = val !== undefined && val !== null ? String(val) : '';
    result = result.split(token).join(strVal);
  });

  // Remove trailing or double hyphens/underscores/delimiters caused by empty variables
  result = result
    .replace(/[-_]{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  if (config.casing && config.casing !== 'none') {
    result = applyCasing(result, config.casing, config.spaceReplacement);
  }

  if (config.sanitizeSpecialChars) {
    result = sanitizeFilename(result, config.spaceReplacement);
  }

  if (!result) {
    result = `output-${counterVal}`;
  }

  return `${result}.${ext}`;
}

function filenameKey(filename: string): string {
  return filename.normalize('NFC').toLowerCase();
}

function stableItemHash(item: ExportBatchItemInput, index: number): string {
  const variables = Object.entries(item.variables || {})
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  const identity = JSON.stringify([
    index,
    item.id,
    item.originalName,
    item.customName || '',
    item.aiSuggestedName || '',
    variables,
  ]);

  // FNV-1a is used only to produce a repeatable filename suffix, not for security.
  let hash = 0x811c9dc5;
  for (let i = 0; i < identity.length; i++) {
    hash ^= identity.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0').slice(-4);
}

function splitFilename(filename: string): { baseName: string; extension: string } {
  const lastDotIndex = filename.lastIndexOf('.');
  return lastDotIndex > 0
    ? { baseName: filename.slice(0, lastDotIndex), extension: filename.slice(lastDotIndex) }
    : { baseName: filename, extension: '' };
}

/**
 * Resolves names for an array of items and handles batch collisions.
 */
export function resolveBatchFilenames(
  items: ExportBatchItemInput[],
  config: NamingConfig,
  format: ExportFormat = 'png',
  reservedFilenames: string[] = []
): string[] {
  const rawFilenames = items.map((item, index) =>
    generateFilenameForItem(item, index, config, format)
  );

  const naturalNames = new Set(rawFilenames.map(filenameKey));
  const reservedNames = new Set(reservedFilenames.map(filenameKey));
  const usedNames = new Set<string>();
  const finalNames: string[] = [];

  rawFilenames.forEach((filename, index) => {
    const rawKey = filenameKey(filename);
    if (!usedNames.has(rawKey) && !reservedNames.has(rawKey)) {
      usedNames.add(rawKey);
      finalNames.push(filename);
      return;
    }

    const { baseName, extension } = splitFilename(filename);
    const strategy = config.collisionStrategy;
    const hash = strategy === 'hash_suffix' ? stableItemHash(items[index]!, index) : '';
    const firstNumericSuffix = strategy === 'counter_pad' ? 2 : 1;
    let numericSuffix = firstNumericSuffix;
    let candidate = strategy === 'hash_suffix'
      ? `${baseName}-${hash}${extension}`
      : `${baseName}-${String(numericSuffix).padStart(
          strategy === 'counter_pad' ? (config.counterPadding || 2) : 1,
          '0'
        )}${extension}`;

    const isAvailable = (name: string) => {
      const key = filenameKey(name);
      return !usedNames.has(key)
        && !reservedNames.has(key)
        && !(naturalNames.has(key) && key !== rawKey);
    };

    while (!isAvailable(candidate)) {
      numericSuffix += 1;
      candidate = strategy === 'hash_suffix'
        ? `${baseName}-${hash}-${numericSuffix - firstNumericSuffix}${extension}`
        : `${baseName}-${String(numericSuffix).padStart(
            strategy === 'counter_pad' ? (config.counterPadding || 2) : 1,
            '0'
          )}${extension}`;
    }

    usedNames.add(filenameKey(candidate));
    finalNames.push(candidate);
  });

  return finalNames;
}
