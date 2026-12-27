// A curated list of lightweight, valid SVG thumbnails for inspiration presets.
// These placeholders keep the editor offline-first until approved product fixtures are imported.

type ProductVisual = 'sneaker' | 'armchair' | 'perfume' | 'camera' | 'backpack' | 'skincare';

interface GalleryImagePreset {
  prompt: string;
  removeMannequin: boolean;
  aspectRatio: string;
}

interface GalleryImage {
  before: string;
  after: string;
  alt: string;
  preset: GalleryImagePreset;
}

const svgDataUri = (svg: string): string => (
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
);

const productMarkup: Record<ProductVisual, string> = {
  sneaker: `
    <path d="M142 228c52 0 95-13 130-39 20 25 50 41 88 49 16 3 27 14 29 29H116c3-25 11-39 26-39Z" fill="var(--product)" />
    <path d="M190 195c35 8 64 5 88-8" stroke="var(--detail)" stroke-width="10" stroke-linecap="round" fill="none" />
    <path d="M128 268h262" stroke="var(--detail)" stroke-width="13" stroke-linecap="round" />
  `,
  armchair: `
    <rect x="151" y="151" width="178" height="102" rx="22" fill="var(--product)" />
    <rect x="128" y="186" width="48" height="88" rx="20" fill="var(--detail)" />
    <rect x="304" y="186" width="48" height="88" rx="20" fill="var(--detail)" />
    <path d="M168 254h144v34H168z" fill="var(--shadow)" opacity=".35" />
  `,
  perfume: `
    <rect x="189" y="126" width="102" height="144" rx="22" fill="var(--product)" />
    <rect x="207" y="98" width="66" height="32" rx="8" fill="var(--detail)" />
    <rect x="221" y="73" width="38" height="25" rx="6" fill="var(--detail)" />
    <rect x="210" y="168" width="60" height="58" rx="14" fill="white" opacity=".45" />
  `,
  camera: `
    <rect x="132" y="147" width="216" height="120" rx="24" fill="var(--product)" />
    <circle cx="240" cy="207" r="55" fill="var(--detail)" />
    <circle cx="240" cy="207" r="31" fill="var(--product)" opacity=".9" />
    <rect x="163" y="119" width="76" height="34" rx="12" fill="var(--detail)" />
  `,
  backpack: `
    <path d="M170 121c0-35 28-62 70-62s70 27 70 62v160H170V121Z" fill="var(--product)" />
    <rect x="193" y="191" width="94" height="63" rx="16" fill="var(--detail)" opacity=".85" />
    <path d="M171 137c-31 27-39 75-25 132" stroke="var(--detail)" stroke-width="12" stroke-linecap="round" fill="none" />
    <path d="M309 137c31 27 39 75 25 132" stroke="var(--detail)" stroke-width="12" stroke-linecap="round" fill="none" />
  `,
  skincare: `
    <rect x="186" y="126" width="88" height="154" rx="18" fill="var(--product)" />
    <rect x="205" y="91" width="50" height="38" rx="8" fill="var(--detail)" />
    <path d="M276 150c42 12 65 39 70 80" stroke="var(--detail)" stroke-width="12" stroke-linecap="round" fill="none" opacity=".75" />
    <path d="M167 166c-31 17-47 43-48 79" stroke="var(--detail)" stroke-width="12" stroke-linecap="round" fill="none" opacity=".55" />
  `,
};

const buildGalleryImage = (
  title: string,
  visual: ProductVisual,
  background: string,
  surface: string,
  product: string,
  detail: string,
): string => svgDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360" style="--product:${product};--detail:${detail};--shadow:#1f2937">
    <title>${title}</title>
    <rect width="480" height="360" fill="${background}" />
    <circle cx="78" cy="72" r="62" fill="${detail}" opacity=".13" />
    <circle cx="407" cy="96" r="92" fill="#ffffff" opacity=".18" />
    <path d="M0 267c82-23 154-30 232-18 91 14 167 7 248-25v136H0z" fill="${surface}" />
    <ellipse cx="240" cy="289" rx="132" ry="20" fill="#111827" opacity=".15" />
    ${productMarkup[visual]}
  </svg>
`);

export const GALLERY_IMAGES: GalleryImage[] = [
  {
    before: buildGalleryImage('Red sneaker product reference', 'sneaker', '#f7f3ef', '#efe2d4', '#c92a2a', '#111827'),
    after: buildGalleryImage('Red sneaker dramatic studio preset', 'sneaker', '#101827', '#253044', '#d63b35', '#f2b84b'),
    alt: 'A vibrant red sneaker with dynamic lighting on a dark background.',
    preset: {
      prompt: 'A vibrant red sneaker with professional, dynamic studio lighting against a dark, moody background, with subtle smoke effects.',
      removeMannequin: false,
      aspectRatio: '1:1',
    },
  },
  {
    before: buildGalleryImage('Light gray armchair reference', 'armchair', '#eef2f7', '#dbe2ea', '#b7c0ca', '#64748b'),
    after: buildGalleryImage('Minimal room armchair preset', 'armchair', '#f8fafc', '#e7edf3', '#cbd5df', '#94a3b8'),
    alt: 'A stylish and modern light gray armchair in a minimalist room setting.',
    preset: {
      prompt: 'A stylish and modern light gray armchair in a minimalist room setting with soft, natural light coming from a large window.',
      removeMannequin: false,
      aspectRatio: '4:5',
    },
  },
  {
    before: buildGalleryImage('Perfume bottle reference', 'perfume', '#fdf2f8', '#f7d4e6', '#f7cadf', '#b76e79'),
    after: buildGalleryImage('Perfume blossom preset', 'perfume', '#fff1f5', '#ffd6e7', '#f8c7dc', '#be6f82'),
    alt: 'An elegant perfume bottle surrounded by cherry blossoms against a soft pink background.',
    preset: {
      prompt: 'An elegant perfume bottle on a reflective surface, surrounded by soft-focus cherry blossoms against a delicate pink background.',
      removeMannequin: false,
      aspectRatio: '1:1',
    },
  },
  {
    before: buildGalleryImage('Camera lens reference', 'camera', '#f3f4f6', '#e5e7eb', '#111827', '#475569'),
    after: buildGalleryImage('Camera lens clean studio preset', 'camera', '#e8edf3', '#cfd8e3', '#111827', '#334155'),
    alt: 'A professional black camera lens against a clean, light gray studio background.',
    preset: {
      prompt: 'A professional black camera lens against a clean, light gray studio background, with soft, diffused lighting.',
      removeMannequin: false,
      aspectRatio: 'original',
    },
  },
  {
    before: buildGalleryImage('Leather backpack reference', 'backpack', '#f5efe8', '#d8c4ad', '#8b5a34', '#5c3921'),
    after: buildGalleryImage('Outdoor backpack preset', 'backpack', '#e7f0ea', '#8aa17d', '#86532f', '#3f5b35'),
    alt: 'A rugged brown leather backpack standing in a natural, rustic outdoor setting.',
    preset: {
      prompt: 'A rugged brown leather backpack standing on a mossy rock in a misty forest, with dappled sunlight filtering through the trees.',
      removeMannequin: false,
      aspectRatio: '4:5',
    },
  },
  {
    before: buildGalleryImage('Skincare bottle reference', 'skincare', '#f8fafc', '#e5e7eb', '#ffffff', '#b79555'),
    after: buildGalleryImage('Skincare leaves preset', 'skincare', '#ecf8ef', '#cfe8d5', '#ffffff', '#4f8a5b'),
    alt: 'A clean white and gold skincare bottle with a dropper, placed amongst green leaves.',
    preset: {
      prompt: 'A clean white and gold skincare bottle with a dropper, placed amongst lush, dew-kissed green leaves with soft, natural lighting.',
      removeMannequin: false,
      aspectRatio: '1:1',
    },
  },
];
