---
name: product-canvas-ai-ops
description: Use when running or verifying Product Canvas AI locally.
---

# Product Canvas AI local checks

1. From the repository root, run `npm ci` with Node.js 22 or later.
2. Run `npm run lint`, `npm test`, `npm run verify:contracts`, and `npm run build`.
3. Start `npm run dev -- --host 127.0.0.1` and open `http://127.0.0.1:4310`. Check the editor and batch routes with synthetic inputs.
4. If sign-in and generation are in scope, use a Firebase project you control and supply local settings from `.env.example`. Keep Gemini and service-account credentials server-side. Never run cloud operations without authorization.
