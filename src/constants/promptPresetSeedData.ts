import type { PromptPreset } from './promptPresetSchema';

const PRODUCT_PRESERVATION_ADD_ONS = [
  {
    id: 'strong-product-preservation',
    label: 'Strong Product Preservation',
    text: 'Preserve the uploaded product design, color, material, proportions, and visible details exactly.',
  },
  {
    id: 'catalog-lighting',
    label: 'Catalog Lighting',
    text: 'Use bright studio lighting, realistic shadows, and clean product visibility.',
  },
] as const;

const COMBINED_REFERENCE_ADD_ONS = [
  {
    id: 'make-accessory-visible',
    label: 'Make Accessory Visible',
    text: 'Make the jewelry more visible while keeping it realistic and naturally worn.',
  },
  {
    id: 'simple-background',
    label: 'Simple Background',
    text: 'Keep the background simple so the fabric and jewelry remain the focus.',
  },
] as const;

export const PROMPT_PRESET_SEED_DATA = [
  {
    id: 'general-clean-catalog-image',
    categoryId: 'image',
    domainId: 'general',
    useCaseId: 'catalog',
    useCaseLabel: 'Catalog',
    title: 'Clean Catalog Product',
    promptText:
      'Use the uploaded product as the exact reference. Create a clean catalog product photo on a bright white studio background with soft realistic shadow. Preserve the product design, color, material, proportions, and visible details exactly. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Best for marketplace, shop, and product-listing images.',
      'Works with one primary uploaded product image.',
    ],
    visibility: ['editor', 'batch', 'copy_export'],
    tags: ['catalog', 'white-background', 'starter'],
  },
  {
    id: 'general-premium-surface-image',
    categoryId: 'image',
    domainId: 'general',
    useCaseId: 'surface_display',
    useCaseLabel: 'Surface Display',
    title: 'Premium Surface Display',
    promptText:
      'Use the uploaded product as the exact reference. Place it on a premium surface that fits the product, such as marble, velvet, glass, wood, or neutral stone. Preserve the product identity exactly and use soft professional lighting, realistic contact shadows, and polished e-commerce photography. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Good starter when the user wants a richer scene without changing the product.',
    ],
    visibility: ['editor', 'batch', 'copy_export'],
    tags: ['surface', 'ecommerce', 'starter'],
  },
  {
    id: 'aso-oke-classic-shoulder-display',
    categoryId: 'image',
    domainId: 'aso_oke',
    useCaseId: 'heritage_display',
    useCaseLabel: 'Heritage Display',
    title: 'Classic Shoulder Display',
    promptText:
      'Use the uploaded Aso-Oke or Aso-Ebi fabric as the main product. Display it elegantly draped over a tall mannequin shoulder form, showing the length, width, texture, pattern, embroidery, and finished edges where possible. Preserve the exact fabric color, weave, shine, and pattern. Use a refined African heritage studio setting with soft professional lighting. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Useful when the uploaded fabric should remain the hero product.',
    ],
    visibility: ['editor', 'batch', 'copy_export'],
    tags: ['aso-oke', 'fabric', 'heritage'],
  },
  {
    id: 'aso-ebi-celebration-group',
    categoryId: 'image',
    domainId: 'aso_ebi',
    useCaseId: 'celebration_group',
    useCaseLabel: 'Celebration Group',
    title: 'Coordinated Aso-Ebi Group',
    promptText:
      'Use the uploaded Aso-Ebi fabric as the exact reference for all outfits. Create a classy group of 3 to 5 well-dressed models styled for a Nigerian celebration, with coordinated outfits made from the same fabric. Preserve the exact color, pattern, shine, and texture. Use natural poses, soft lighting, and polished event-fashion photography. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Use after the fabric reference is clear enough for outfit generation.',
    ],
    visibility: ['editor', 'batch', 'copy_export'],
    tags: ['aso-ebi', 'group', 'celebration'],
  },
  {
    id: 'jewelry-clean-catalog-image',
    categoryId: 'image',
    domainId: 'jewelry',
    useCaseId: 'catalog',
    useCaseLabel: 'Catalog',
    title: 'Jewelry Catalog Shot',
    promptText:
      'Use the uploaded jewelry as the exact product reference. Place it on a clean white or soft neutral studio background with a realistic shadow. Preserve the exact jewelry shape, stone placement, bead color, metal color, clasp, proportions, and shine. Make it look like a premium online store catalog photo with sharp detail. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Use when the jewelry product needs a clean shop-ready image.',
    ],
    visibility: ['editor', 'batch', 'copy_export'],
    tags: ['jewelry', 'catalog', 'white-background'],
  },
  {
    id: 'jewelry-macro-detail-image',
    categoryId: 'image',
    domainId: 'jewelry',
    useCaseId: 'detail',
    useCaseLabel: 'Detail',
    title: 'Macro Jewelry Detail',
    promptText:
      'Use the uploaded jewelry as the exact product reference. Create a detailed macro close-up that shows shine, texture, stones, beads, metal finish, and craftsmanship. Preserve the exact product design and colors. Use shallow depth of field, soft highlight reflections, and premium jewelry photography. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'Useful for close-up product-detail marketing shots.',
    ],
    visibility: ['editor', 'copy_export'],
    tags: ['jewelry', 'macro', 'detail'],
  },
  {
    id: 'combined-aso-oke-jewelry-model',
    categoryId: 'image',
    domainId: 'combined_outfit_accessory',
    useCaseId: 'combined_model',
    useCaseLabel: 'Combined Model Styling',
    title: 'Aso-Oke Model With Jewelry',
    promptText:
      'Use the uploaded references as the exact source for the Aso-Oke or Aso-Ebi fabric and the jewelry. Create an elegant model wearing the fabric in a refined traditional fashion look, styled naturally with the jewelry. Preserve the fabric pattern, color, weave, and embroidery exactly. Preserve the jewelry design, stones, beads, metal color, shine, and proportions exactly. Use realistic shadows, natural skin tones, and premium fashion campaign quality. No text, no logo, no watermark.',
    addOns: COMBINED_REFERENCE_ADD_ONS,
    workflowNotes: [
      'Designed for future multi-reference workflows.',
      'Until multi-reference upload exists, use the strongest reference first and apply follow-up edits carefully.',
    ],
    visibility: ['editor', 'copy_export'],
    tags: ['combined', 'aso-oke', 'aso-ebi', 'jewelry', 'multi-reference-future'],
  },
  {
    id: 'combined-product-pairing-flat-lay',
    categoryId: 'image',
    domainId: 'combined_outfit_accessory',
    useCaseId: 'pairing_flat_lay',
    useCaseLabel: 'Pairing Flat Lay',
    title: 'Fabric And Jewelry Flat Lay',
    promptText:
      'Use the uploaded fabric and jewelry references exactly. Create a premium flat lay where the jewelry is placed naturally on or beside the fabric to show how the products pair together. Preserve the exact fabric design and jewelry design. Use soft studio lighting, realistic shadows, clean composition, and luxury boutique styling. No text, no logo, no watermark.',
    addOns: COMBINED_REFERENCE_ADD_ONS,
    workflowNotes: [
      'Good for combined product storytelling without requiring a full model scene.',
    ],
    visibility: ['editor', 'copy_export'],
    tags: ['combined', 'flat-lay', 'pairing'],
  },
  {
    id: 'fabric-luxury-reveal-reel',
    categoryId: 'video_reel',
    domainId: 'aso_oke',
    useCaseId: 'product_reveal',
    useCaseLabel: 'Product Reveal',
    title: 'Fabric Luxury Reveal Reel',
    promptText:
      'Create a 7-second luxury product reel using the uploaded Aso-Oke or Aso-Ebi as the exact fabric reference. Start with a close-up of the weave and embroidery, then slowly pull back to reveal the fabric elegantly draped on a mannequin shoulder. Preserve the exact fabric design. Use soft studio lighting, realistic fabric movement, and premium boutique styling. No text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'For future video-generation workflows; keep separate from image prompts.',
    ],
    visibility: ['copy_export'],
    tags: ['video', 'reel', 'fabric'],
  },
  {
    id: 'jewelry-macro-sparkle-reel',
    categoryId: 'video_reel',
    domainId: 'jewelry',
    useCaseId: 'product_reveal',
    useCaseLabel: 'Product Reveal',
    title: 'Jewelry Macro Sparkle Reel',
    promptText:
      'Create a 6-second luxury jewelry reel using the uploaded jewelry as the exact product reference. Start with a macro sparkle close-up, then slowly rotate to reveal the full design on a velvet or neutral studio surface. Preserve the exact shape, stones, beads, metal color, and shine. Premium lighting, no text, no logo, no watermark.',
    addOns: PRODUCT_PRESERVATION_ADD_ONS,
    workflowNotes: [
      'For future video-generation workflows; keep separate from captions and ad copy.',
    ],
    visibility: ['copy_export'],
    tags: ['video', 'reel', 'jewelry'],
  },
  {
    id: 'combined-fashion-reveal-reel',
    categoryId: 'video_reel',
    domainId: 'combined_outfit_accessory',
    useCaseId: 'combined_reveal',
    useCaseLabel: 'Combined Reveal',
    title: 'Fabric And Jewelry Reveal Reel',
    promptText:
      'Create an 8-second fashion reel using the uploaded Aso-Oke or Aso-Ebi fabric and jewelry references exactly. Start with a close-up of the jewelry against the fabric, then reveal the model wearing both products in a graceful pose. Preserve both product designs exactly. Use soft luxury lighting and realistic motion. No text, no logo, no watermark.',
    addOns: COMBINED_REFERENCE_ADD_ONS,
    workflowNotes: [
      'Designed for future multi-reference video or reel workflows.',
    ],
    visibility: ['copy_export'],
    tags: ['video', 'reel', 'combined', 'multi-reference-future'],
  },
  {
    id: 'aso-oke-elegance-caption',
    categoryId: 'caption',
    domainId: 'aso_oke',
    useCaseId: 'social_caption',
    useCaseLabel: 'Social Caption',
    title: 'Aso-Oke Elegance Caption',
    promptText:
      'Write five short social captions for a premium Aso-Oke product image. Keep the tone elegant, celebratory, and culturally refined. Mention texture, celebration, and timeless style without adding false product claims.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for future caption tooling.',
    ],
    visibility: ['copy_export'],
    tags: ['caption', 'aso-oke', 'social'],
  },
  {
    id: 'jewelry-glow-caption',
    categoryId: 'caption',
    domainId: 'jewelry',
    useCaseId: 'social_caption',
    useCaseLabel: 'Social Caption',
    title: 'Jewelry Glow Caption',
    promptText:
      'Write five short social captions for a jewelry product image. Keep the tone graceful, stylish, and photo-ready. Focus on sparkle, finishing touch, outfit styling, and special moments without overpromising.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for future caption tooling.',
    ],
    visibility: ['copy_export'],
    tags: ['caption', 'jewelry', 'social'],
  },
  {
    id: 'combined-complete-look-caption',
    categoryId: 'caption',
    domainId: 'combined_outfit_accessory',
    useCaseId: 'social_caption',
    useCaseLabel: 'Social Caption',
    title: 'Complete Look Caption',
    promptText:
      'Write five short social captions for a combined fabric and jewelry fashion image. Keep the message about a complete celebration look, where the textile carries culture and the jewelry adds polish.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for combined outfit plus accessory marketing.',
    ],
    visibility: ['copy_export'],
    tags: ['caption', 'combined', 'social'],
  },
  {
    id: 'general-shop-ad-copy',
    categoryId: 'ad_copy',
    domainId: 'general',
    useCaseId: 'shop_ad',
    useCaseLabel: 'Shop Ad',
    title: 'General Shop Ad Copy',
    promptText:
      'Write three concise ad-copy options for a product image. Use a clear hook, one benefit-focused sentence, and a short call to action. Keep it premium, honest, and suitable for an online shop.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for future ad-copy tooling.',
    ],
    visibility: ['copy_export'],
    tags: ['ad-copy', 'shop', 'general'],
  },
  {
    id: 'aso-ebi-celebration-ad-copy',
    categoryId: 'ad_copy',
    domainId: 'aso_ebi',
    useCaseId: 'celebration_ad',
    useCaseLabel: 'Celebration Ad',
    title: 'Aso-Ebi Celebration Ad',
    promptText:
      'Write three concise ad-copy options for an Aso-Ebi celebration product image. Highlight coordinated beauty, premium styling, memorable events, and easy shopping without making unavailable service promises.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for celebration-focused product ads.',
    ],
    visibility: ['copy_export'],
    tags: ['ad-copy', 'aso-ebi', 'celebration'],
  },
  {
    id: 'combined-full-look-ad-copy',
    categoryId: 'ad_copy',
    domainId: 'combined_outfit_accessory',
    useCaseId: 'complete_look_ad',
    useCaseLabel: 'Complete Look Ad',
    title: 'Complete Look Ad Copy',
    promptText:
      'Write three concise ad-copy options for a combined fabric and jewelry look. Position the image as a complete celebration outfit idea, with rich textile detail and jewelry as the finishing touch. Keep the copy classy, direct, and shop-ready.',
    addOns: [],
    workflowNotes: [
      'Text-generation preset for future combined styling campaigns.',
    ],
    visibility: ['copy_export'],
    tags: ['ad-copy', 'combined', 'complete-look'],
  },
] satisfies readonly PromptPreset[];
