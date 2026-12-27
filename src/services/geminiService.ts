
// FIX: The `Type` enum is not exported from the `@google/genai` module according to the provided type declarations.
// It has been removed from the import and its usages are replaced with their string literal values ('OBJECT', 'ARRAY', 'STRING').
import { auth } from '../lib/firebase';
export interface GeminiResponse {
  text?: string;
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
      }>;
    };
  }>;
}

export interface GeminiClient {
  models: {
    generateContent: (request: { model: string; contents: unknown; config?: Record<string, unknown> }) => Promise<GeminiResponse>;
  };
}

export const createGeminiClient = (): GeminiClient => ({
  models: {
    generateContent: async ({ model, contents, config }) => {
      let authToken: string | undefined;
      try {
        if (auth?.currentUser) {
          authToken = await auth.currentUser.getIdToken();
        }
      } catch (err) {
        console.warn('Could not retrieve auth token:', err);
      }

      const response = await fetch('/api/gemini/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ model, contents, config }),
      });
      const payload = (await response.json().catch(() => null)) as (GeminiResponse & { error?: string }) | null;
      if (!response.ok) {
        const serverError = typeof payload?.error === 'string' && payload.error ? payload.error : null;
        const message = serverError
          || (response.status === 403
            ? 'API key is invalid or unauthorized. Please select a valid API key in AI Studio.'
            : response.status === 429
              ? 'The AI service is currently busy. Please wait a moment and try again.'
              : `Gemini request failed with status ${response.status}.`);
        const requestError = Object.assign(new Error(message), { status: response.status });
        throw requestError;
      }
      return payload ?? {};
    },
  },
});

// FIX: Defined and exported the 'ImagePart' interface to resolve an import error in AssetDrawer.tsx.
export interface ImagePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export interface ReferenceImageOption {
  dataUrl: string;
  mimeType: string;
  type: 'ingredient' | 'model' | 'style';
  label?: string;
}

export interface StyleCategory {
  id: string;
  label: string;
  description: string;
  prompts: string[];
}

// Options for standard edits
export interface ProcessEditOptions {
  imageDataUrl: string;
  mimeType: string;
  referenceImages?: ReferenceImageOption[];
  primaryGoal: 'edit' | 'remove_bg';
  customPrompt: string;
  removeMannequin?: boolean;
  removeWatermark?: boolean;
  addShadow?: boolean;
  addReflection?: boolean;
  outputAspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K' | '512px';
  backgroundOption?: {
    type: 'transparent' | 'white' | 'custom';
    color?: string;
  };
  modelTier?: ModelTier;
  signal?: AbortSignal;
}

// Options for background replacement
interface ProcessBackgroundReplacementOptions {
  productImageDataUrl: string;
  productMimeType: string;
  backgroundImageDataUrl: string;
  backgroundMimeType: string;
  addShadow: boolean;
  addReflection: boolean;
  modelTier?: ModelTier;
  signal?: AbortSignal;
}

export type ModelTier = 'standard' | 'pro';

// FIX: Updated model names to follow the latest GenAI guidelines for Gemini 3 and 2.5 series.
export const GEMINI_MODELS = {
  standard: {
    text: 'gemini-3.5-flash',
    image: 'gemini-3.1-flash-image',
  },
  pro: {
    text: 'gemini-3.1-pro-preview',
    image: 'gemini-3-pro-image',
  },
};
const MODELS = GEMINI_MODELS;

export const buildImageGenerationConfig = (imageSize?: string) => ({
  responseModalities: ['IMAGE', 'TEXT'],
  ...(imageSize ? { imageConfig: { imageSize } } : {}),
});

export interface AiSuggestions {
  prompts: string[];
  colors: string[];
}

/**
 * A helper function to parse raw Gemini API errors and create user-friendly messages.
 * It specifically handles rate-limiting/quota errors and provides a gentler message.
 * @param error The raw error object caught from the AI SDK.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parseAndThrowFriendlyError = (error: any) => {
  console.error("RAW GEMINI ERROR:", error);
  // Pass through AbortErrors directly so they can be handled by the caller logic
  if (error.name === 'AbortError') {
      throw error;
  }

  let friendlyMessage = 'Processing failed due to an unexpected issue. Please try again shortly.';
  const rawMessage = (error?.message || '').toLowerCase();

  // Prioritize checking for keywords related to rate limiting, as this is the most common user-facing issue.
  if (
    rawMessage.includes('quota') ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('daily limit') ||
    rawMessage.includes('resource_exhausted') ||
    rawMessage.includes('429')
  ) {
    // Try to extract a retry time if available in the message
    const retryMatch = rawMessage.match(/retry in ([\d.]+s)/i);
    const retryInfo = retryMatch ? ` Please wait about ${retryMatch[1]} and try again.` : ' Please try again later.';

    friendlyMessage =
      'The service is currently busy due to high demand or quota limits reached.' + retryInfo;
  }
  // Handle the specific, known error when the AI refuses the request.
  else if (rawMessage.includes('the ai did not return an image')) {
    friendlyMessage = error.message; // Use original casing for our custom message.
  } else if (typeof error?.message === 'string' && error.message.trim() && !error.message.includes('{') && !error.message.toLowerCase().includes('key')) {
    friendlyMessage = error.message;
  }

  throw new Error(friendlyMessage);
};

/**
 * A wrapper to execute a function with retries specifically for 429 (Rate Limit) errors.
 */
async function executeWithRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delay = 2000
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const rawMessage = (error?.message || '').toLowerCase();
    const isRateLimit =
      rawMessage.includes('quota') ||
      rawMessage.includes('rate limit') ||
      rawMessage.includes('resource_exhausted') ||
      rawMessage.includes('429');

    if (isRateLimit && retries > 0) {
      let waitTime = delay;
      const retryMatch = rawMessage.match(/retry in ([\d.]+)s/i);
      if (retryMatch && retryMatch[1]) {
        waitTime = (parseFloat(retryMatch[1]) + 1) * 1000; // parse float and add 1 sec buffer
      } else if (rawMessage.includes('quota exceeded')) {
         // if it's a quota issue but no specific time, wait longer
         waitTime = Math.max(delay, 5000);
      }

      console.warn(`Rate limit hit, retrying in ${waitTime}ms... (${retries} retries left)`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return executeWithRetry(fn, retries - 1, waitTime * 2);
    }
    throw error;
  }
}

// FIX: Added the missing generateImage function which is used by GalleryGenerator.tsx.
export const generateImage = async (
  ai: GeminiClient,
  prompt: string,
  modelTier: ModelTier = 'standard',
): Promise<string> => {
  try {
    const modelName = MODELS[modelTier].image;
    const response = await executeWithRetry(() => ai.models.generateContent({
      model: modelName,
      contents: { parts: [{ text: prompt }] },
    }));

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      (part: any) => part.inlineData,
    );
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    throw new Error('The AI did not return an image.');
  } catch (error) {
    parseAndThrowFriendlyError(error);
    throw new Error('Unreachable code');
  }
};

/**
 * Detects the bounding box of the primary subject in an image.
 * Returns normalized coordinates [ymin, xmin, ymax, xmax].
 */
export const generate4kVersion = async (
  ai: GeminiClient,
  imageDataUrl: string,
  modelTier: ModelTier = 'standard'
): Promise<string> => {
  try {
    const mimeTypeMatch = imageDataUrl.match(/^data:([^;]+);/);
    const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : 'image/png';
    const base64Data = getBase64FromDataUrl(imageDataUrl);
    // A prompt to preserve the image but enhance resolution
    const prompt = 'Precisely preserve the exact layout, colors, and subject of this image but output a high-fidelity 4K version.';

    const modelName = MODELS[modelTier].image;

    // We request native 4K using the imageSize parameter
    const response = await executeWithRetry(() => ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: prompt },
        ],
      },
      config: buildImageGenerationConfig('4K'),
    }));

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (part: any) => part.inlineData,
    );
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    throw new Error('The AI did not return a 4K image.');
  } catch (error) {
    parseAndThrowFriendlyError(error);
    throw new Error('Unreachable code');
  }
};

export const getSubjectCoordinates = async (
  ai: GeminiClient,
  imageDataUrl: string,
  mimeType: string,
): Promise<[number, number, number, number] | null> => {
  try {
    const base64Data = getBase64FromDataUrl(imageDataUrl);

    // We use the Flash text model for fast, cheap analysis
    const response = await executeWithRetry(() => ai.models.generateContent({
      model: MODELS.standard.text,
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Identify the primary product in this image and return its bounding box as a JSON array of four normalized floats: [ymin, xmin, ymax, xmax]. Return ONLY the JSON array." },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          items: { type: 'NUMBER' }
        }
      }
    }));

    const coords = JSON.parse((response.text || '').trim() || 'null');
    if (Array.isArray(coords) && coords.length === 4) {
      return coords as [number, number, number, number];
    }
    return null;
  } catch (err) {
    console.error("Coordinate detection failed:", err);
    return null;
  }
};

/**
 * Generates a concise, descriptive filename for an image.
 */
export const generateFilenameFromImage = async (
  ai: GeminiClient,
  imageDataUrl: string,
  mimeType: string,
): Promise<string> => {
  try {
    const base64Data = getBase64FromDataUrl(imageDataUrl);
    const prompt = `
      Analyze this product image. Generate a concise, descriptive filename (max 5 words).
      Use Title Case with spaces. Do not include file extensions.
      Examples: "Red Leather Sneaker", "Vintage Blue Vase", "Modern Office Chair".
      Return ONLY the text string.
    `;

    const response = await executeWithRetry(() => ai.models.generateContent({
      model: MODELS.standard.text, // Use Flash for speed
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: prompt },
        ],
      },
    }));

    const name = (response.text || '').trim();
    // Basic sanitization to ensure it's a valid-ish filename part
    return name.replace(/[/\\?%*:|"<>]/g, '').trim();
  } catch (error) {
    console.error("Failed to generate filename:", error);
    throw new Error("Could not generate name.");
  }
};

export const analyzeImageForSuggestions = async (
  ai: GeminiClient,
  imageDataUrl: string,
  mimeType: string,
  modelTier: ModelTier = 'standard',
): Promise<AiSuggestions> => {
  try {
    const base64Data = getBase64FromDataUrl(imageDataUrl);

    // Base prompts
    const promptInstructions = `
        Analyze the provided product image. Identify its material, style, and likely e-commerce context.
        Generate a JSON object with a key "prompts" containing an array of exactly 5 creative and specific prompt ideas for a compelling e-commerce scene.
        Do not include markdown.
    `;

    const colorInstructions = `
        Analyze the provided product image.
        Generate a JSON object with a key "palettes" containing:
        - "professional": ["<3 hex codes>"]
        - "vibrant": ["<3 hex codes>"]
        - "neutral": ["<3 hex codes>"]
        Ensure all colors are accessible hex codes.
        Do not include markdown.
    `;

    const combinedInstructions = `
        Analyze the provided product image. Identify its material, style, and likely e-commerce context.
        Generate a JSON object containing:
        1. "prompts": An array of exactly 5 creative, specific e-commerce prompt ideas.
        2. "palettes": An object with three keys ("professional", "vibrant", "neutral"), each containing an array of 3 accessible hex color strings.
        Do not include markdown.
    `;

    // Schemas
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const promptSchema: any = {
      type: 'OBJECT',
      properties: {
        prompts: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const colorSchema: any = {
      type: 'OBJECT',
      properties: {
        palettes: {
          type: 'OBJECT',
          properties: {
            professional: { type: 'ARRAY', items: { type: 'STRING' } },
            vibrant: { type: 'ARRAY', items: { type: 'STRING' } },
            neutral: { type: 'ARRAY', items: { type: 'STRING' } },
          },
        },
      },
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const combinedSchema: any = {
      type: 'OBJECT',
      properties: {
        prompts: promptSchema.properties.prompts,
        palettes: colorSchema.properties.palettes,
      },
    };

    let prompts: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let palettes: any = {};

    if (modelTier === 'pro') {
      // Hybrid Strategy:
      // 1. Use Pro (Thinking) for high-quality Prompts.
      // 2. Use Flash (Fast) for reliable Color extraction (Pro sometimes fails simple JSON tasks when overthinking).
      // Run in parallel for efficiency.

      const promptPromise = executeWithRetry(() => ai.models.generateContent({
        model: MODELS.pro.text,
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType } },
            { text: promptInstructions },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: promptSchema,
          // Enable thinking for better creative direction
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          thinkingConfig: { thinkingBudget: 1024 } as any,
        },
      }));

      const colorPromise = executeWithRetry(() => ai.models.generateContent({
        model: MODELS.standard.text, // Always use Flash for colors
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType } },
            { text: colorInstructions },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: colorSchema,
        },
      }));

      const [promptRes, colorRes] = await Promise.all([
        promptPromise,
        colorPromise,
      ]);

      const promptJson = JSON.parse((promptRes.text || '').trim() || '{}');
      const colorJson = JSON.parse((colorRes.text || '').trim() || '{}');

      prompts = Array.isArray(promptJson?.prompts) ? promptJson.prompts : [];
      palettes = colorJson?.palettes || {};
    } else {
      // Standard Strategy:
      // Use Flash for everything in a single fast call.
      const response = await executeWithRetry(() => ai.models.generateContent({
        model: MODELS.standard.text,
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType } },
            { text: combinedInstructions },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: combinedSchema,
        },
      }));

      const json = JSON.parse((response.text || '').trim() || '{}');
      prompts = Array.isArray(json?.prompts) ? json.prompts : [];
      palettes = json?.palettes || {};
    }

    // Flatten color palettes
    const colorSet = new Set<string>();
    if (palettes) {
      (palettes.professional || []).forEach((c: string) => colorSet.add(c));
      (palettes.vibrant || []).forEach((c: string) => colorSet.add(c));
      (palettes.neutral || []).forEach((c: string) => colorSet.add(c));
    }
    const colors = Array.from(colorSet);

    return { prompts, colors };
  } catch (error) {
    console.error('Error fetching AI suggestions:', error);
    // On error, return an empty object to prevent crashes.
    return { prompts: [], colors: [] };
  }
};

const getBase64FromDataUrl = (dataUrl: string) => {
  if (!dataUrl) return '';
  const parts = dataUrl.split(',');
  return parts.length > 1 ? parts[1] : dataUrl;
};

// --- "EDIT SCENE" and "REMOVE BACKGROUND" FUNCTION ---

export const processEditOrRemoveBg = async (
  ai: GeminiClient,
  options: ProcessEditOptions,
): Promise<string> => {
  try {
    const {
      imageDataUrl,
      mimeType,
      referenceImages,
      primaryGoal,
      customPrompt,
      removeMannequin,
      removeWatermark,
      addShadow,
      addReflection,
      outputAspectRatio,
      backgroundOption,
      modelTier = 'standard',
      signal, // Extract signal
    } = options;

    if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
    }

    let prompt: string;
    const refinementInstructions: string[] = [];

    // Pre-generation cleanup & scene building
    if (removeMannequin)
      refinementInstructions.push(
        'remove any mannequin and reconstruct the product',
      );
    if (removeWatermark) refinementInstructions.push('remove any watermarks');
    if (addShadow)
      refinementInstructions.push(
        'add a soft, realistic shadow on the surface consistent with the lighting',
      );
    if (addReflection)
      refinementInstructions.push(
        'add a subtle, natural reflection on the surface',
      );

    const getRefinementString = () => {
      if (refinementInstructions.length === 0) return '';
      const prefix = ' As part of this single process, also ';
      return (
        prefix +
        refinementInstructions.join(', and ') +
        '. The final image must preserve the original composition, subject, and colors unless otherwise specified by a creative prompt.'
      );
    };

    if (primaryGoal === 'edit') {
      const shouldResize = outputAspectRatio !== 'original';
      if (shouldResize) {
        const editingInstruction = customPrompt
          ? `The user's creative direction is: '${customPrompt}'. You must integrate this direction into the final scene.`
          : 'Your creative task is to generate a clean, professional, and seamless background that complements the product and fills the new scene.';

        prompt = `
CRITICAL INSTRUCTION: Your primary goal is to perform an AI outpainting task. The final generated image MUST have an exact aspect ratio of ${outputAspectRatio}. This is a NON-NEGOTIABLE CONSTRAINT.

The user has provided an image that has been pre-placed on a larger, transparent canvas with the correct ${outputAspectRatio} dimensions. Your task is to generate a realistic surrounding scene that completely fills all transparent areas of this canvas.

${editingInstruction}

The original product must be seamlessly integrated into the newly generated environment. The final output must be a single, complete image with no transparency.

MANDATORY RULES:
1. The final image's aspect ratio MUST BE ${outputAspectRatio}.
2. Under NO circumstances should you alter the aspect ratio or generate an image with different proportions inside the canvas.
3. DO NOT add black bars, letterboxing, or pillarboxing. The final image content MUST fill the entire canvas, edge to edge.

${getRefinementString()}
`;
      } else {
        prompt =
          (customPrompt ||
            'Place this product in a clean, professional studio environment with complementary lighting.') +
          getRefinementString();
      }
    } else {
      // primaryGoal is 'remove_bg'
      let bgInstruction = 'a transparent background'; // Use fragments for better sentence construction
      if (backgroundOption?.type === 'white') {
        bgInstruction = 'a perfectly white background (#FFFFFF)';
      } else if (
        backgroundOption?.type === 'custom' &&
        backgroundOption.color
      ) {
        bgInstruction = `a solid, uniform color background with the exact hex code ${backgroundOption.color}. Ensure no text, including the hex code itself, is visible in the final image.`;
      }

      const shouldResize = outputAspectRatio !== 'original';

      if (shouldResize) {
        prompt = `
CRITICAL INSTRUCTION: Your primary goal is to perform an AI outpainting task. The final generated image MUST have an exact aspect ratio of ${outputAspectRatio}. This is a NON-NEGOTIABLE CONSTRAINT.

The user has provided an image that has been pre-placed on a larger, transparent canvas with the correct ${outputAspectRatio} dimensions. Your task is to first perfectly isolate the product from its original background, and then generate ${bgInstruction} that completely fills all transparent areas of this canvas.

The original product must be seamlessly integrated into the newly generated background. The final output must be a single, complete image.

MANDATORY RULES:
1. The final image's aspect ratio MUST BE ${outputAspectRatio}.
2. Under NO circumstances should you alter the aspect ratio or generate an image with different proportions inside the canvas.
3. DO NOT add black bars, letterboxing, or pillarboxing. The final image content MUST fill the entire canvas, edge to edge.
4. If the user's prompt implies a different shape (e.g., "tall", "wide"), YOU MUST IGNORE THE SHAPE IMPLICATION and only use the stylistic elements, forcing them into the ${outputAspectRatio} frame.

${getRefinementString()}
`;
      } else {
        prompt = `Remove the background from this product photo. The output should have ${bgInstruction}.${getRefinementString()}`;
      }
    }

    // Build multi-modal parts array (Primary image + Reference images + Instructions text)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const contentsParts: any[] = [
      {
        inlineData: { data: getBase64FromDataUrl(imageDataUrl), mimeType },
      },
    ];

    if (referenceImages && referenceImages.length > 0) {
      let refText = '\n\nADDITIONAL REFERENCE IMAGES PROVIDED FOR COMPOSITION:\n';
      referenceImages.forEach((ref, index) => {
        contentsParts.push({
          inlineData: { data: getBase64FromDataUrl(ref.dataUrl), mimeType: ref.mimeType },
        });
        const typeLabel = ref.type === 'ingredient'
          ? 'INGREDIENT / PATTERN / MATERIAL'
          : ref.type === 'model'
            ? 'MODEL / SUBJECT CONTEXT'
            : 'STYLE / ENVIRONMENT';
        refText += `- Reference Image ${index + 1} (${typeLabel}${ref.label ? `: ${ref.label}` : ''}): Incorporate this reference image's ${ref.type === 'ingredient' ? 'material, pattern (e.g. Aso-Oke, traditional weave, silk, texture), or fabric ingredients' : 'model, pose, or scene setting context'}.\n`;
      });
      refText += `CRITICAL MULTI-REFERENCE INSTRUCTION: Keep the primary product from Image 1 intact and featured as the central focus. Harmoniously blend it with the patterns/ingredients and/or model context from the reference image(s). Ensure crisp 4K photorealistic lighting and detail.\n`;
      prompt += refText;
    }

    contentsParts.push({ text: prompt });

    const modelName = MODELS[modelTier].image;

    const generatePromise = executeWithRetry(() => ai.models.generateContent({
      model: modelName,
      contents: {
        parts: contentsParts,
      },
      config: {
          responseModalities: ['IMAGE', 'TEXT'],
          ...(options.imageSize ? { imageConfig: { imageSize: options.imageSize } } : {})
      },
    }));

    // Wrap in race condition if signal exists to allow client-side abort
    const response = await (signal
        ? Promise.race([
            generatePromise,
            new Promise<never>((_, reject) => {
                signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
            })
          ])
        : generatePromise);

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (part: any) => part.inlineData,
    );
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    // If no image is returned, throw a specific error that our parser can catch.
    throw new Error(
      'The AI did not return an image. It might have refused the request due to safety policies. Please adjust your prompt or try a different image.',
    );
  } catch (error) {
    // Use our new parser to throw a clean, user-friendly error
    parseAndThrowFriendlyError(error);
    // This line is unreachable, but necessary to satisfy TypeScript's return type.
    throw new Error('Unreachable code');
  }
};

// --- "REPLACE BACKGROUND" FUNCTION ---

export const processBackgroundReplacement = async (
  ai: GeminiClient,
  options: ProcessBackgroundReplacementOptions,
): Promise<string> => {
  try {
    const {
      productImageDataUrl,
      productMimeType,
      backgroundImageDataUrl,
      backgroundMimeType,
      addShadow,
      addReflection,
      modelTier = 'standard',
      signal, // Extract signal
    } = options;

    if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
    }

    const refinementInstructions: string[] = [];
    if (addShadow)
      refinementInstructions.push(
        'add a soft, realistic shadow for the product on the new background',
      );
    if (addReflection)
      refinementInstructions.push(
        'add a subtle, natural reflection for the product on the new background',
      );

    const refinementString =
      refinementInstructions.length > 0
        ? ` When doing so, you must also ${refinementInstructions.join(' and ')}.`
        : '';

    const prompt = `You are a professional photo compositor. You have been given two images.
        - The FIRST image contains the PRIMARY PRODUCT.
        - The SECOND image is the new BACKGROUND.

        Your task is to perfectly isolate the primary product from its original background in the first image and realistically composite it onto the new background from the second image. The final image must be a seamless composition.

        CRITICAL: You must match the lighting, shadows, and color temperature of the product to the new background to ensure it looks completely natural. Do not alter the product itself in any other way.
        ${refinementString}`;

    const modelName = MODELS[modelTier].image;

    const generatePromise = executeWithRetry(() => ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          { text: prompt },
          {
            inlineData: {
              data: getBase64FromDataUrl(productImageDataUrl),
              mimeType: productMimeType,
            },
          },
          {
            inlineData: {
              data: getBase64FromDataUrl(backgroundImageDataUrl),
              mimeType: backgroundMimeType,
            },
          },
        ],
      },
      config: { responseModalities: ['IMAGE', 'TEXT'] },
    }));

    // Wrap in race condition if signal exists to allow client-side abort
    const response = await (signal
        ? Promise.race([
            generatePromise,
            new Promise<never>((_, reject) => {
                signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
            })
          ])
        : generatePromise);

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (part: any) => part.inlineData,
    );
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    throw new Error(
      'The AI did not return an image. It might have refused the request due to safety policies. Please try again.',
    );
  } catch (error) {
    parseAndThrowFriendlyError(error);
    throw new Error('Unreachable code');
  }
};

// --- "INTERACTIVE OBJECT REMOVAL" (IN-PAINTING) FUNCTION ---

export const processInpainting = async (
  ai: GeminiClient,
  baseImageUrl: string,
  maskImageUrl: string,
  mimeType: string,
  modelTier: ModelTier = 'standard',
  prompt?: string,
): Promise<string> => {
  try {
    const modelName = MODELS[modelTier].image;

    // Extract system instruction
    const systemInstruction =
      'You are an expert photo editor. Your task is to perform a seamless in-painting operation.';
    let userPrompt =
      'RULES:\n' +
      '1. The second image provided is a MASK. \n' +
      '2. WHITE pixels in the mask represent areas to REMOVE and FILL.\n' +
      '3. BLACK pixels in the mask represent areas to KEEP UNCHANGED.\n' +
      '4. Intelligently fill the WHITE areas using the surrounding context of the original image.\n' +
      '5. The result must be photorealistic. Lighting, shadows, and texture must match perfectly.\n' +
      '6. Do NOT alter any part of the image covered by BLACK pixels.';

    if (prompt) {
      userPrompt += `\n7. IMPORTANT INSTRUCTION FOR FILLING THE MASKED AREA: "${prompt}"`;
    }

    const response = await executeWithRetry(() => ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          { text: userPrompt },
          {
            inlineData: { data: getBase64FromDataUrl(baseImageUrl), mimeType },
          },
          {
            inlineData: {
              data: getBase64FromDataUrl(maskImageUrl),
              mimeType: 'image/png',
            },
          },
        ],
      },
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        systemInstruction: { parts: [{ text: systemInstruction }] },
      },
    }));

    const imagePart = response.candidates?.[0]?.content?.parts?.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (part: any) => part.inlineData,
    );
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    throw new Error(
      'The AI did not return an image. It might have refused the request due to safety policies. Please try again.',
    );
  } catch (error) {
    parseAndThrowFriendlyError(error);
    throw new Error('Unreachable code');
  }
};
