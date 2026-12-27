// A lightweight offline background library for the "Replace Background" feature.
// These valid SVG data URLs replace the previous broken placeholder WebP strings.

interface BackgroundImage {
  name: string;
  src: string;
  alt: string;
}

const svgDataUri = (svg: string): string => (
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
);

const buildBackground = (
  title: string,
  base: string,
  surface: string,
  accent: string,
  texture: 'marble' | 'wood' | 'moss' | 'concrete' | 'sand' | 'studio',
): string => {
  const textureMarkup = {
    marble: '<path d="M15 180c80-35 142 28 219-13 54-29 91-19 132 12 38 28 67 21 99 0" stroke="#b8c0ca" stroke-width="5" opacity=".45" fill="none" /><path d="M0 239c91-20 140 17 213-6 81-26 133-2 267-19" stroke="#cfd6df" stroke-width="4" opacity=".5" fill="none" />',
    wood: '<path d="M0 210h480M0 246h480M0 283h480" stroke="#8b5e34" stroke-width="5" opacity=".35" /><path d="M70 192c55 26 107 26 158 0M264 270c42-18 82-18 121 0" stroke="#6f4725" stroke-width="4" opacity=".35" fill="none" />',
    moss: '<circle cx="90" cy="235" r="28" fill="#537047" opacity=".7" /><circle cx="148" cy="258" r="39" fill="#6f8b5f" opacity=".6" /><circle cx="348" cy="230" r="50" fill="#4f6a43" opacity=".55" />',
    concrete: '<path d="M31 219h418M60 258h330M22 297h300" stroke="#87909d" stroke-width="3" opacity=".28" /><circle cx="371" cy="254" r="48" fill="#ffffff" opacity=".07" />',
    sand: '<path d="M0 219c70 17 143 17 217 0s159-16 263 8v133H0z" fill="#e4c98d" opacity=".85" /><circle cx="96" cy="254" r="3" fill="#b9965c" /><circle cx="276" cy="292" r="3" fill="#b9965c" /><circle cx="384" cy="249" r="3" fill="#b9965c" />',
    studio: '<circle cx="240" cy="150" r="118" fill="#ffffff" opacity=".08" /><path d="M0 268h480v92H0z" fill="#101827" opacity=".65" />',
  }[texture];

  return svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
      <title>${title}</title>
      <rect width="480" height="360" fill="${base}" />
      <circle cx="408" cy="76" r="92" fill="${accent}" opacity=".16" />
      <path d="M0 198c88-30 171-33 249-10 83 24 158 17 231-22v194H0z" fill="${surface}" />
      ${textureMarkup}
    </svg>
  `);
};

export const BACKGROUND_IMAGES: BackgroundImage[] = [
  {
    name: 'White Marble Countertop',
    src: buildBackground('White marble countertop', '#f7f9fc', '#edf1f5', '#9aa8b7', 'marble'),
    alt: 'A clean, elegant white marble countertop with soft gray veins, suitable for luxury products.',
  },
  {
    name: 'Oak Wood Table',
    src: buildBackground('Oak wood table', '#ead6bd', '#c99a63', '#7a4d28', 'wood'),
    alt: 'A warm, rustic oak wood table with a clear grain texture, perfect for natural or lifestyle products.',
  },
  {
    name: 'Mossy Forest Rock',
    src: buildBackground('Mossy forest rock', '#dfe9df', '#8a9483', '#4e6d45', 'moss'),
    alt: 'A natural, moss-covered rock in a misty forest, ideal for outdoor or rugged products.',
  },
  {
    name: 'Polished Concrete',
    src: buildBackground('Polished concrete floor', '#d9dee5', '#aeb6c2', '#64748b', 'concrete'),
    alt: 'A modern, polished dark concrete floor, giving a minimalist and industrial feel.',
  },
  {
    name: 'Sandy Beach',
    src: buildBackground('Sandy beach scene', '#bfe7f5', '#f1d9a2', '#f59e0b', 'sand'),
    alt: 'A bright, sunny beach with soft white sand and a blurred ocean background.',
  },
  {
    name: 'Dark Studio',
    src: buildBackground('Dark studio spotlight', '#121826', '#1f2937', '#f8fafc', 'studio'),
    alt: 'A dark, moody studio background with a subtle spotlight effect, perfect for dramatic shots.',
  },
];
