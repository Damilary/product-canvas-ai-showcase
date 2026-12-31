# Product Canvas AI

I built Product Canvas AI because producing consistent product shots across multiple angles, backgrounds, and catalog variations meant setting up a new shoot or repeating manual prompts for every item. It is AI product-imagery generation and batch creative studio software: I use the editor for single images and Batch Studio when I need to apply one setup across an entire catalog.

Project history and batch state live in the browser. AI operations send the inputs they need to Gemini through the app server. The Gemini key stays on the server.

## Run locally

Use Node.js 22 or later and npm. To install dependencies and start the app:

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:4310. You can browse the app without cloud configuration; sign-in and AI generation need your own Firebase and Gemini setup.

For sign-in, copy `.env.example` to `.env` and fill in the Firebase web app fields. Set `FIREBASE_PROJECT_ID` to the same project, enable Google sign-in in Firebase, and configure Firestore with `firestore.rules`. If you use a named Firestore database, set `VITE_FIREBASE_DATABASE_ID`. For AI generation, provide Firebase Admin application default credentials and set the server-only `GEMINI_API_KEY`. Never commit `.env` or service-account credentials.

```sh
npm run lint
npm test
npm run verify:contracts
npm run build
```

The pricing screen is a preview. Billing is not connected.

## Workspaces & license

Start at `/main-editor` for individual images, `/batch` for catalog generation, or `/batch-remove` for batch object removal.

Built by Abdulrahman Damilare Jimoh ([Veloce Creative](https://github.com/veloce-creative)). All rights reserved. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
