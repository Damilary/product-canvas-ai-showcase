import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as geminiService from './geminiService';

describe('geminiService', () => {
  it('exposes the proxy client factory', () => {
    assert.ok(geminiService);
    assert.equal(typeof geminiService.createGeminiClient, 'function');
  });
  it('keeps model identifiers centralized', () => {
    assert.deepEqual(geminiService.GEMINI_MODELS, {
      standard: { text: 'gemini-3.5-flash', image: 'gemini-3.1-flash-image' },
      pro: { text: 'gemini-3.1-pro-preview', image: 'gemini-3-pro-image' },
    });
  });
  it('builds requested image-size config', () => {
    assert.deepEqual(geminiService.buildImageGenerationConfig('4K'), {
      responseModalities: ['IMAGE', 'TEXT'],
      imageConfig: { imageSize: '4K' },
    });
  });
  it('omits image config when no resolution is requested', () => {
    assert.deepEqual(geminiService.buildImageGenerationConfig(), { responseModalities: ['IMAGE', 'TEXT'] });
  });
  it('requests image and text modalities for native 4K upgrades', async () => {
    let request: Parameters<geminiService.GeminiClient['models']['generateContent']>[0] | undefined;
    const ai: geminiService.GeminiClient = {
      models: {
        generateContent: async (nextRequest) => {
          request = nextRequest;
          return {
            candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'aGVsbG8=' } }] } }],
          };
        },
      },
    };

    const result = await geminiService.generate4kVersion(ai, 'data:image/png;base64,YWJj');

    assert.equal(result, 'data:image/png;base64,aGVsbG8=');
    assert.deepEqual(request?.config, geminiService.buildImageGenerationConfig('4K'));
    assert.deepEqual(request?.config?.responseModalities, ['IMAGE', 'TEXT']);
  });
  it('preserves proxy HTTP status so the batch retry policy can classify transient failures', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(
      JSON.stringify({ error: 'The AI service is temporarily unavailable.' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );

    try {
      const client = geminiService.createGeminiClient();
      await assert.rejects(
        client.models.generateContent({ model: 'gemini-3.5-flash', contents: {} }),
        error => error instanceof Error && (error as Error & { status?: number }).status === 503,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
