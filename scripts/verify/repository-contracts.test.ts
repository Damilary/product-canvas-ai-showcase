import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '../..');
const read = (relativePath: string) => readFileSync(resolve(root, relativePath), 'utf8');

describe('Product Canvas AI repository contracts', () => {
  it('keeps the canonical editor route, /editor redirect, and the eight current routes explicit', () => {
    const app = read('src/App.tsx');
    const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(routes, [
      '/',
      '/editor',
      '/main-editor',
      '/batch',
      '/batch-remove',
      '/features',
      '/features/:featureId',
      '/pricing',
    ]);
    assert.match(app, /<Route path="\/editor"\s+element=\{<Navigate to="\/main-editor" replace \/>\}\s*\/>/);
    assert.doesNotMatch(app, /\bEditorPage\b/);
    assert.doesNotMatch(app, /navigate\(['"]\/main-editor['"]/);
  });

  it('keeps Gemini SDK access server-side across all client source files', () => {
    const findClientFiles = (dir: string): string[] => {
      const results: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
          results.push(...findClientFiles(fullPath));
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') || entry.name.endsWith('.html'))) {
          results.push(fullPath);
        }
      }
      return results;
    };

    const srcDir = resolve(root, 'src');
    const allClientFiles = [
      ...findClientFiles(srcDir),
      resolve(root, 'index.html'),
      resolve(root, 'index.tsx'),
    ];

    assert.ok(allClientFiles.length > 20, 'Expected multiple client files in src');

    for (const filePath of allClientFiles) {
      const source = readFileSync(filePath, 'utf8');
      assert.doesNotMatch(source, /from\s+['"]@google\/genai['"]/);
      assert.doesNotMatch(source, /process\.env\.API_KEY/);
      assert.doesNotMatch(source, /process\.env\.GEMINI_API_KEY/);
    }

    const server = read('server.ts');
    assert.match(server, /from "@google\/genai"/);
    assert.match(server, /process\.env\.GEMINI_API_KEY/);
    assert.doesNotMatch(server, /process\.env\.API_KEY/);
    assert.match(server, /verifyIdToken\(token, true\)/);
    assert.deepEqual(server.match(/verifyIdToken\(/g), ['verifyIdToken(']);
    assert.doesNotMatch(server, /token\.split\(/);
    assert.match(server, /if \(!token \|\| !firebaseAdminAuth\) return null/);
  });

  it('enforces Gemini proxy security boundary and model allowlist on the server', () => {
    const server = read('server.ts');
    assert.match(server, /GEMINI_MODEL_ALLOWLIST/);
    assert.match(server, /!GEMINI_MODEL_ALLOWLIST\.has\(model\)/);
    assert.match(server, /!decodedToken/);
    assert.match(server, /res\.status\(401\)/);
    assert.match(server, /GEMINI_RATE_LIMIT_MAX_BUCKETS/);
    assert.match(server, /geminiRateLimitBuckets\.delete\(key\)/);
    assert.match(server, /toSafeGeminiResponse/);

    const geminiService = read('src/services/geminiService.ts');
    const modelRegistry = geminiService.match(/export const GEMINI_MODELS = \{([\s\S]*?)\n\};/)?.[1];
    assert.ok(modelRegistry, 'GEMINI_MODELS must be an explicit exported registry');
    const activeModels = [...modelRegistry.matchAll(/^\s+(?:text|image):\s*['"]([^'"]+)['"]/gm)]
      .map(([, modelId]) => modelId);
    assert.equal(activeModels.length, 4, 'standard and pro tiers must each declare a text and image route');
    for (const modelId of activeModels) {
      assert.ok(server.includes(`"${modelId}"`), `Server allowlist must include ${modelId}`);
    }
  });

  it('keeps dependency and test-runner contracts reproducible', () => {
    const pkg = JSON.parse(read('package.json')) as {
      dependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const lock = read('package-lock.json');

    assert.equal(pkg.dependencies['@google/genai'], '2.0.0');
    assert.equal(pkg.scripts.test, 'node --import tsx --test');
    assert.equal(pkg.scripts['verify:contracts'], 'node --import tsx --test scripts/verify/repository-contracts.test.ts');
    assert.match(lock, /"@google\/genai": "2\.0\.0"/);
    assert.doesNotMatch(lock, /"@google\/genai": "latest"/);
  });

  it('prevents client entitlement escalation', () => {
    const rules = read('firestore.rules');
    assert.match(rules, /affectedKeys\(\)\.hasOnly\(\[/);
    assert.match(rules, /'email'/);
    assert.doesNotMatch(rules, /allow\s+write:\s+if\s+isOwner\(\)/);
    assert.match(rules, /subscriptionTier.*server-controlled/s);
  });

  it('does not describe disconnected pricing as active checkout', () => {
    const pricing = read('src/pages/PricingPage/PricingPage.tsx');
    assert.doesNotMatch(pricing, /checkout gateway connection is active/i);
    assert.match(pricing, /billing is not connected/i);
  });

  it('connects to configured named Firestore database and guards auth state resilience', () => {
    const fb = read('src/lib/firebase.ts');
    assert.match(fb, /firestoreDatabaseId/);
    assert.match(fb, /VITE_FIREBASE_DATABASE_ID/);
    assert.doesNotMatch(fb, /firebase-applet-config/);
    const env = read('.env.example');
    for (const name of ['GEMINI_API_KEY', 'FIREBASE_PROJECT_ID', 'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID',
      'VITE_FIREBASE_DATABASE_ID']) {
      assert.match(env, new RegExp(`^${name}=$`, 'm'));
    }
    assert.match(fb, /getFirestore\(app,\s*firebaseConfig\.firestoreDatabaseId\)/);

    const authCtx = read('src/contexts/AuthContext.tsx');
    assert.match(authCtx, /subscriptionTier:\s*'free'/);
    assert.match(authCtx, /tokens:\s*10/);
    assert.doesNotMatch(authCtx, /alert\(/);
  });

  it('maintains canonical editor navigation and accessible design system contracts', () => {
    const globalSidebar = read('src/components/GlobalSidebar/GlobalSidebar.tsx');
    assert.match(globalSidebar, /to:\s*'\/main-editor'/);
    assert.doesNotMatch(globalSidebar, /to:\s*'\/editor'/);
    assert.match(globalSidebar, /Single Studio Editor/);

    const header = read('src/components/Header/Header.tsx');
    assert.match(header, /to="\/main-editor"/);
    assert.doesNotMatch(header, /to="\/editor"/);
    assert.doesNotMatch(header, /via\.placeholder\.com/);

    const sidebar = read('src/components/Sidebar/Sidebar.tsx');
    assert.match(sidebar, /to="\/main-editor"/);
    assert.doesNotMatch(sidebar, /['"]\/editor['"]/);

    const subHeader = read('src/components/SubHeader/SubHeader.tsx');
    assert.match(subHeader, /path === '\/main-editor'/);
    assert.doesNotMatch(subHeader, /['"]\/editor['"]/);

    const css = read('index.css');
    assert.match(css, /prefers-reduced-motion:\s*reduce/);
    assert.match(css, /:focus-visible/);
    assert.match(css, /\.btn-secondary/);
  });

  it('enforces responsive layout contracts across batch and editor surfaces', () => {
    const batchCss = read('src/pages/BatchPage/BatchPage.css');
    assert.match(batchCss, /@media\s*\(max-width:\s*1100px\)[\s\S]*?\.batch-status-bar[\s\S]*?margin-left:\s*-1\.25rem/);
    assert.match(batchCss, /@media\s*\(max-width:\s*900px\)[\s\S]*?\.batch-status-bar[\s\S]*?margin-left:\s*-1rem/);
    assert.match(batchCss, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.batch-status-bar[\s\S]*?margin-left:\s*-0\.75rem/);

    const batchRemoveCss = read('src/pages/BatchRemoveObjectPage/BatchRemoveObjectPage.css');
    assert.match(batchRemoveCss, /@media\s*\(max-width:\s*900px\)[\s\S]*?\.batch-workspace[\s\S]*?overflow:\s*visible/);
    assert.match(batchRemoveCss, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.batch-workspace[\s\S]*?padding:\s*0\.75rem/);

    const mainEditorCss = read('src/pages/MainEditorPage/MainEditorPage.css');
    assert.match(mainEditorCss, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.main-editor-layout\s*>\s*\.global-sidebar[\s\S]*?display:\s*none/);
  });

  it('enforces Batch Studio lifecycle export resilience and streaming memory cleanup', () => {
    const batchPage = read('src/pages/BatchPage/BatchPage.tsx');
    assert.match(batchPage, /No completed outputs available to export\./);
    assert.match(batchPage, /exportBatchFormatsToZip\(/);
    assert.match(batchPage, /objectUrlsToRevoke\.forEach/);
    assert.match(batchPage, /failureSummary/);

    const exportService = read('src/services/exportService.ts');
    assert.match(exportService, /includeDataUrl:\s*false/);
    assert.match(exportService, /blobToUint8Array\(rendered\.blob\)/);
    assert.match(exportService, /zipChunks\.length = 0/);
    assert.match(exportService, /failureCount:\s*failed\.length/);
    assert.match(exportService, /failedFiles:\s*failed/);
  });

  it('enforces extensible batch capacity contract and queue architecture boundaries', () => {
    const batchTypes = read('src/types/batch.ts');
    assert.match(batchTypes, /export interface BatchCapacityConfig/);
    assert.match(batchTypes, /defaultOperatingCapacity:\s*50/);
    assert.match(batchTypes, /maxQueueItems:\s*500/);

    const batchUtils = read('src/utils/batchUtils.ts');
    assert.match(batchUtils, /calculateBackoffDelay/);
    assert.match(batchUtils, /isTransientError/);
    assert.match(batchUtils, /onBackpressure/);
    assert.match(batchUtils, /onTelemetryUpdate/);
  });

  it('enforces Batch Object Remover resilience and accessibility contracts', () => {
    const batchRemovePage = read('src/pages/BatchRemoveObjectPage/BatchRemoveObjectPage.tsx');
    assert.match(batchRemovePage, /No completed outputs available to export\./);
    assert.match(batchRemovePage, /cleanBase64/);
    assert.match(batchRemovePage, /aria-label="Drag slider before\/after comparison"/);
    assert.match(batchRemovePage, /partialFailures/);
  });

  it('enforces canvas architecture memory bounds and texture unloading contracts', () => {
    const maskingCanvas = read('src/components/MaskingCanvas/MaskingCanvas.tsx');
    assert.match(maskingCanvas, /MAX_CANVAS_HISTORY = 15/);
    assert.match(maskingCanvas, /Assets\.unload/);
    assert.match(maskingCanvas, /historyRef/);

    const mainEditorPage = read('src/pages/MainEditorPage/MainEditorPage.tsx');
    assert.match(mainEditorPage, /while \(newHistory\.length > 20\)/);
  });

  it('keeps human-facing docs versionable', () => {
    const gitignore = read('.gitignore');
    assert.doesNotMatch(gitignore, /^docs\/$/m);
  });
});
