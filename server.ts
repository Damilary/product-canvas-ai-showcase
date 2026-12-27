import express from "express";
import { GoogleGenAI } from "@google/genai";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { createServer as createViteServer } from "vite";
import { existsSync } from "fs";
import path from "path";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const GEMINI_MODEL_ALLOWLIST = new Set([
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-3.1-pro-preview",
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-3-pro-image",
]);

const GEMINI_RATE_LIMIT_WINDOW_MS = 60_000;
const GEMINI_RATE_LIMIT_MAX_REQUESTS = 120;
const GEMINI_RATE_LIMIT_MAX_BUCKETS = 10_000;
const geminiRateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getGeminiApiKey = () => process.env.GEMINI_API_KEY;

const firebaseProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
const firebaseAdminAuth = firebaseProjectId
  ? getAdminAuth(getApps()[0] ?? initializeApp({ projectId: firebaseProjectId }))
  : null;

const getBearerToken = (authorization: string | undefined) => {
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  return token || null;
};

const authenticateRequest = async (authorization: string | undefined) => {
  const token = getBearerToken(authorization);
  if (!token || !firebaseAdminAuth) return null;
  try {
    return await firebaseAdminAuth.verifyIdToken(token, true);
  } catch {
    return null;
  }
};

const isGeminiRateLimited = (clientId: string) => {
  const now = Date.now();

  // Bound memory even when many authenticated users make requests over time.
  for (const [key, bucket] of geminiRateLimitBuckets) {
    if (bucket.resetAt <= now) geminiRateLimitBuckets.delete(key);
  }

  if (geminiRateLimitBuckets.size >= GEMINI_RATE_LIMIT_MAX_BUCKETS && !geminiRateLimitBuckets.has(clientId)) {
    return true;
  }

  const existing = geminiRateLimitBuckets.get(clientId);

  if (!existing || existing.resetAt <= now) {
    geminiRateLimitBuckets.set(clientId, {
      count: 1,
      resetAt: now + GEMINI_RATE_LIMIT_WINDOW_MS,
    });
    return false;
  }

  existing.count += 1;
  return existing.count > GEMINI_RATE_LIMIT_MAX_REQUESTS;
};

const toSafeGeminiResponse = (response: unknown) => {
  const candidateResponse = response as {
    text?: string;
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: {
            mimeType?: string;
            data?: string;
          };
        }>;
      };
    }>;
  };

  return {
    text: candidateResponse.text ?? "",
    candidates:
      candidateResponse.candidates?.map((candidate) => ({
        content: {
          parts:
            candidate.content?.parts
              ?.map((part) => {
                if (
                  typeof part.inlineData?.mimeType === "string" &&
                  typeof part.inlineData?.data === "string"
                ) {
                  return {
                    inlineData: {
                      mimeType: part.inlineData.mimeType,
                      data: part.inlineData.data,
                    },
                  };
                }

                if (typeof part.text === "string") {
                  return { text: part.text };
                }

                return null;
              })
              .filter((part): part is NonNullable<typeof part> => part !== null) ?? [],
        },
      })) ?? [],
  };
};

async function startServer() {
  const app = express();
  let cliPort: string | undefined;
  const portIndex = process.argv.indexOf("--port");
  if (portIndex !== -1 && process.argv[portIndex + 1]) {
    cliPort = process.argv[portIndex + 1];
  }
  let cliHost: string | undefined;
  const hostIndex = process.argv.indexOf("--host");
  if (hostIndex !== -1 && process.argv[hostIndex + 1]) {
    cliHost = process.argv[hostIndex + 1];
  }

  const configuredPort = cliPort ?? process.env.PORT ?? process.env.PCA_PORT;
  const PORT = configuredPort ? Number.parseInt(configuredPort, 10) : 4310;
  const HOST = cliHost ?? process.env.HOST ?? "0.0.0.0";

  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error(`Invalid port "${configuredPort}". Set PORT to a number between 1 and 65535.`);
  }

  app.use(express.json({ limit: "50mb" }));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/gemini/generate", async (req, res) => {
    const authHeader = req.get("authorization");
    const decodedToken = await authenticateRequest(authHeader);

    if (!decodedToken) {
      return res.status(401).json({
        error: authHeader
          ? "Invalid or expired authentication token."
          : "Authentication is required to use AI generation. A valid Firebase Bearer token must be provided.",
      });
    }

    const clientId = decodedToken.uid;
    if (isGeminiRateLimited(clientId)) {
      res.setHeader("Retry-After", "60");
      return res.status(429).json({
        error: "The AI service is receiving too many requests. Please wait briefly and try again.",
      });
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error: "AI service is not configured on the server. Check the local server environment and restart the app.",
      });
    }

    if (!isRecord(req.body)) {
      return res.status(400).json({ error: "Invalid Gemini request body." });
    }

    const { model, contents, config } = req.body;
    if (typeof model !== "string" || !GEMINI_MODEL_ALLOWLIST.has(model)) {
      return res.status(400).json({ error: "Unsupported Gemini model requested." });
    }

    if (typeof contents === "undefined") {
      return res.status(400).json({ error: "Gemini request contents are required." });
    }

    if (typeof config !== "undefined" && !isRecord(config)) {
      return res.status(400).json({ error: "Invalid Gemini request config." });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
      const response = await ai.models.generateContent({
        model,
        contents: contents as any,
        config: config as any,
      });

      return res.json(toSafeGeminiResponse(response));
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message.toLowerCase() : "";
      const isRateOrQuota =
        rawMessage.includes("quota") ||
        rawMessage.includes("rate limit") ||
        rawMessage.includes("resource_exhausted") ||
        rawMessage.includes("429");
      const isInvalidKey =
        rawMessage.includes("api_key_invalid") ||
        rawMessage.includes("api key not valid");

      console.error("Gemini proxy request failed:", error);

      if (isInvalidKey) {
        return res.status(403).json({
          error: "The configured Gemini API key is invalid or not authorized. Please select or provide a valid API key in AI Studio.",
        });
      }

      return res.status(isRateOrQuota ? 429 : 502).json({
        error: isRateOrQuota
          ? "The AI service is currently busy due to rate limits. Please try again later."
          : "Gemini request failed. Please try again shortly.",
      });
    }
  });

  // Vite middleware for development or Static Serving for Production
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting Vite development server middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve the built Vite assets
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer();
