import { FixtureSpecification } from '../types';

// Synthetic SVG diagrams only. These are not representative product photos
// and cannot be used as image-quality evaluation fixtures.
function makeSvgDataUrl(title: string, category: string, primaryColor: string, detailSvgContent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
    <rect width="800" height="800" fill="#f4f5f7"/>
    <rect x="50" y="50" width="700" height="700" rx="20" fill="#ffffff" stroke="#e1e4e8" stroke-width="4"/>
    <text x="400" y="100" font-family="sans-serif" font-size="24" font-weight="bold" fill="#333333" text-anchor="middle">${title}</text>
    <text x="400" y="130" font-family="sans-serif" font-size="16" fill="#666666" text-anchor="middle">Category: ${category}</text>
    <g transform="translate(200, 200)">
      <rect x="0" y="0" width="400" height="400" rx="16" fill="${primaryColor}" opacity="0.15" stroke="${primaryColor}" stroke-width="3"/>
      ${detailSvgContent}
    </g>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SYNTHETIC_FIXTURE_SPECIFICATIONS: FixtureSpecification[] = [
  {
    id: 'fix-apparel-01',
    title: 'Silk Evening Dress on Mannequin',
    category: 'fashion_apparel',
    difficultCases: ['fine_details_stitching', 'thin_straps_edges', 'translucent_materials'],
    description: 'Delicate silk gown with fine lace embroidery and ultra-thin spaghetti straps.',
    targetWorkflow: 'studio_background',
    inputImageDataUrl: makeSvgDataUrl(
      'Silk Evening Dress',
      'Fashion & Apparel',
      '#e63946',
      `<path d="M150,40 Q200,10 250,40 L300,350 Q200,380 100,350 Z" fill="#e63946" opacity="0.8"/>
       <line x1="160" y1="10" x2="160" y2="40" stroke="#a81c27" stroke-width="2"/>
       <line x1="240" y1="10" x2="240" y2="40" stroke="#a81c27" stroke-width="2"/>
       <circle cx="200" cy="180" r="15" fill="none" stroke="#ffffff" stroke-dasharray="3,3"/>`
    ),
    expectedAttributes: [
      'Preserve spaghetti straps without tearing or blurring',
      'Maintain lace embroidery stitching pattern without hallucination',
      'Keep soft drape and silk sheen'
    ]
  },
  {
    id: 'fix-electronics-01',
    title: 'Matte Black Smartphone with OLED Glass Screen',
    category: 'electronics_gadgets',
    difficultCases: ['reflective_surface', 'fine_text_logos'],
    description: 'Sleek smartphone featuring glossy glass screen reflection and microscopic bezel brand mark.',
    targetWorkflow: 'relighting',
    inputImageDataUrl: makeSvgDataUrl(
      'Matte Smartphone',
      'Electronics & Gadgets',
      '#1d3557',
      `<rect x="120" y="30" width="160" height="340" rx="24" fill="#111111" stroke="#444444" stroke-width="4"/>
       <rect x="130" y="50" width="140" height="300" rx="12" fill="#050505"/>
       <text x="200" y="330" font-family="sans-serif" font-size="10" fill="#888888" text-anchor="middle">PRO-CANVAS</text>
       <line x1="135" y1="55" x2="220" y2="280" stroke="#ffffff" stroke-width="2" opacity="0.25"/>`
    ),
    expectedAttributes: [
      'Screen bezel and edge geometry must remain perfectly straight',
      'Brand logo "PRO-CANVAS" must remain legible',
      'Glass reflection gradient must align with key light'
    ]
  },
  {
    id: 'fix-cosmetics-01',
    title: 'Translucent Serum Bottle with Gold Cap',
    category: 'cosmetics_beauty',
    difficultCases: ['translucent_materials', 'reflective_surface', 'fine_text_logos'],
    description: 'Glass dropper bottle containing translucent pink serum with foil embossed typography.',
    targetWorkflow: 'studio_background',
    inputImageDataUrl: makeSvgDataUrl(
      'Translucent Serum',
      'Cosmetics & Beauty',
      '#f72585',
      `<rect x="160" y="40" width="80" height="60" fill="#ffb703" stroke="#b58302" stroke-width="2"/>
       <path d="M140,100 L260,100 L250,340 C250,360 230,370 200,370 C170,370 150,360 150,340 Z" fill="#f72585" opacity="0.5" stroke="#f72585" stroke-width="3"/>
       <text x="200" y="200" font-family="serif" font-size="14" font-weight="bold" fill="#7209b7" text-anchor="middle">HYDRA GLOW</text>`
    ),
    expectedAttributes: [
      'Refraction through translucent bottle fluid must look natural',
      'Gold metallic cap reflections must avoid specular burn',
      'Fine serif brand text "HYDRA GLOW" must not be distorted'
    ]
  },
  {
    id: 'fix-jewelry-01',
    title: 'Diamond Ring on Velvet Pedestal',
    category: 'jewelry_watches',
    difficultCases: ['reflective_surface', 'fine_details_stitching', 'harsh_shadows'],
    description: 'Prong-set solitaire diamond ring with micro-pave band detailing.',
    targetWorkflow: 'shadow_generation',
    inputImageDataUrl: makeSvgDataUrl(
      'Diamond Solitaire',
      'Jewelry & Watches',
      '#7209b7',
      `<circle cx="200" cy="220" r="100" fill="none" stroke="#ffb703" stroke-width="20"/>
       <polygon points="200,80 180,110 220,110" fill="#4cc9f0" stroke="#4895ef" stroke-width="2"/>
       <circle cx="200" cy="100" r="25" fill="#e0f7fa" opacity="0.9" stroke="#4cc9f0" stroke-width="2"/>`
    ),
    expectedAttributes: [
      'Diamond facets and caustic light refraction preserved',
      'Micro-pave prongs must not be smoothed out',
      'Ground contact shadow must be precisely anchored at ring base'
    ]
  },
  {
    id: 'fix-home-01',
    title: 'Minimalist Wooden Chair on Cluttered Studio Floor',
    category: 'home_furniture',
    difficultCases: ['complex_background_clutter', 'harsh_shadows'],
    description: 'Oak wood armchair needing clean object isolation and studio backdrop replacement.',
    targetWorkflow: 'object_removal',
    inputImageDataUrl: makeSvgDataUrl(
      'Oak Armchair',
      'Home & Furniture',
      '#f4a261',
      `<path d="M120,150 L280,150 L280,240 L120,240 Z" fill="#e76f51"/>
       <rect x="130" y="240" width="20" height="130" fill="#2a9d8f"/>
       <rect x="250" y="240" width="20" height="130" fill="#2a9d8f"/>
       <line x1="80" y1="360" x2="320" y2="340" stroke="#d62828" stroke-width="6"/>`
    ),
    expectedAttributes: [
      'Clutter in original background cleanly separated from wood legs',
      'Natural wood grain texture preserved without AI blurring',
      'Contact shadow beneath chair legs realistic'
    ]
  },
  {
    id: 'fix-footwear-01',
    title: 'Running Sneaker with Mesh Fabric and Thin Laces',
    category: 'footwear',
    difficultCases: ['fine_details_stitching', 'thin_straps_edges'],
    description: 'High-performance running shoe with intricate breathable mesh pattern and floating laces.',
    targetWorkflow: 'studio_background',
    inputImageDataUrl: makeSvgDataUrl(
      'Running Sneaker',
      'Footwear',
      '#2a9d8f',
      `<path d="M80,250 C120,200 240,180 340,230 C360,280 340,320 80,320 Z" fill="#2a9d8f"/>
       <path d="M180,210 L230,250 M195,205 L245,245" stroke="#ffffff" stroke-width="4"/>
       <circle cx="150" cy="270" r="40" fill="none" stroke="#264653" stroke-width="2" stroke-dasharray="2,2"/>`
    ),
    expectedAttributes: [
      'Shoe lace contours crisp against new background',
      'Knit mesh surface texture details intact',
      'Sole rubber tread edge cleanly masked'
    ]
  },
  {
    id: 'fix-food-01',
    title: 'Artisan Gourmet Burger with Condiment Drips',
    category: 'food_beverage',
    difficultCases: ['translucent_materials', 'complex_background_clutter'],
    description: 'Gourmet burger featuring glossy melted cheese, fresh lettuce edge detail, and moisture drops.',
    targetWorkflow: 'batch_recrop',
    inputImageDataUrl: makeSvgDataUrl(
      'Gourmet Burger',
      'Food & Beverage',
      '#e76f51',
      `<path d="M100,180 C100,100 300,100 300,180 Z" fill="#e9c46a"/>
       <rect x="90" y="185" width="220" height="25" fill="#2a9d8f"/>
       <rect x="85" y="210" width="230" height="40" fill="#e76f51"/>
       <path d="M95,250 C95,310 305,310 305,250 Z" fill="#e9c46a"/>`
    ),
    expectedAttributes: [
      'Glistening surface highlights on melted cheese retained',
      'Organic wavy edges of lettuce leaves isolated without clipping',
      'Appetizing warm color tone preserved'
    ]
  }
];
