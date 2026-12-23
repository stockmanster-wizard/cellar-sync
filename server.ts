import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateSommelierTastingNotes } from './src/domain/cellar/tastingGenerator';
import { APP_VERSION } from './src/data/releases';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const httpOptions = { headers: { 'User-Agent': 'aistudio-build' } };
  return apiKey ? new GoogleGenAI({ apiKey, httpOptions }) : new GoogleGenAI({ httpOptions });
}

function formatGeminiErrorMessage(err: any): string {
  const raw = err?.message || String(err || 'Failed to parse wine label.');
  try {
    const parsed = JSON.parse(raw);
    const apiErr = parsed?.error;
    if (apiErr?.message) {
      if (
        apiErr.message.includes('API key not valid') ||
        apiErr.details?.some((d: any) => d?.reason === 'API_KEY_INVALID')
      ) {
        return 'Your attached Gemini API key is invalid or expired. Please select a valid API key in AI Studio Settings > Secrets.';
      }
      return apiErr.message;
    }
  } catch {
    // Not a JSON string
  }
  if (raw.includes('API key not valid') || raw.includes('API_KEY_INVALID')) {
    return 'Your attached Gemini API key is invalid or expired. Please select a valid API key in AI Studio Settings > Secrets.';
  }
  return raw;
}

function isValidPublicImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      hostname === 'localhost' ||
      hostname.startsWith('127.') ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '::' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('169.254.') ||
      hostname.startsWith('fc00:') ||
      hostname.startsWith('fd00:') ||
      hostname.startsWith('fe80:') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// In-memory rate limiter with periodic cleanup
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 20; // 20 requests per minute per IP

// Periodically evict expired rate limit entries to prevent memory growth
setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap.entries()) {
    if (now > record.resetTime) {
      rateLimitMap.delete(ip);
    }
  }
}, 5 * 60 * 1000).unref();

function rateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  let record = rateLimitMap.get(ip);
  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(ip, record);
  } else {
    record.count++;
    if (record.count > RATE_LIMIT_MAX_REQUESTS) {
      const retryAfterSeconds = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many requests. Please wait a minute before trying again.',
      });
    }
  }
  next();
}

function generateFallbackTastingNotes(parsed: any): string {
  return generateSommelierTastingNotes(
    parsed.varietal || '',
    parsed.style || '',
    parsed.region || '',
    parsed.wineName || ''
  );
}

function isAiPlaceholder(notes: string): boolean {
  if (!notes) return true;
  const lower = notes.toLowerCase().trim();
  return (
    lower === '' ||
    lower === 'n/a' ||
    lower === 'none' ||
    lower === '-' ||
    lower.includes('not visible') ||
    lower.includes('not provided') ||
    lower.includes('not on label') ||
    lower.includes('unknown')
  );
}

async function startServer() {
  const app = express();
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // Trust proxy for correct IP resolution behind load balancers / reverse proxies
  app.set('trust proxy', 1);

  // Apply rate limiter BEFORE heavy body parsing on AI/proxy endpoints
  app.use(
    ['/api/parse-label', '/api/ask-cellar', '/api/search-label-candidates', '/api/proxy-label-image'],
    rateLimiter
  );

  // Allow parsing base64 image uploads up to 20MB
  app.use(express.json({ limit: '20mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      appVersion: APP_VERSION,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // POST /api/parse-label
  app.post('/api/parse-label', async (req, res) => {
    try {
      const { imageBase64, mimeType = 'image/jpeg' } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: 'imageBase64 string is required.' });
      }

      // Strip data URL scheme prefix if sent by browser FileReader
      const detectedMatch = imageBase64.match(/^data:([a-zA-Z0-9/+-]+);base64,/);
      const effectiveMimeType = detectedMatch?.[1] || mimeType || 'image/jpeg';
      const cleanBase64 = imageBase64.replace(/^data:[a-zA-Z0-9/+-]+;base64,/, '');

      const systemPrompt =
        "Extract wine metadata from the label. Identify producer, wine name, vintage (use 'NV' if none), region/appellation, country, predominant grape varietal, style (must be one of: Sparkling Wine, Light-Bodied White Wine, Full-Bodied White Wine, Aromatic (Sweet) White Wine, Rosé Wine, Light-Bodied Red Wine, Medium-Bodied Red Wine, Full-Bodied Red Wine, Dessert Wine), alcohol percentage as a number if visible (e.g. 14.5), and estimated drinking window formatted as 'YYYY - YYYY'. For tastingNotes, synthesize an expert 1-2 sentence sommelier tasting profile (aromas, palate structure, and tannins) appropriate for this specific wine producer, varietal, and region. Output strictly according to schema.";

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              { text: systemPrompt },
              {
                inlineData: {
                  mimeType: effectiveMimeType,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              producer: { type: Type.STRING },
              wineName: { type: Type.STRING },
              vintage: { type: Type.STRING },
              region: { type: Type.STRING },
              country: { type: Type.STRING },
              varietal: { type: Type.STRING },
              style: { type: Type.STRING },
              alcoholPercent: { type: Type.NUMBER },
              tastingNotes: { type: Type.STRING },
              drinkingWindow: { type: Type.STRING },
            },
            required: ['producer', 'vintage', 'region', 'country', 'varietal', 'tastingNotes'],
          },
          temperature: 0.2,
          maxOutputTokens: 1000,
        },
      });

      const outputText = response?.text;
      if (!outputText) {
        throw new Error('Gemini returned an empty response.');
      }

      const parsedData = JSON.parse(outputText);
      if (isAiPlaceholder(parsedData.tastingNotes)) {
        parsedData.tastingNotes = generateFallbackTastingNotes(parsedData);
      }
      return res.json({ success: true, data: parsedData });
    } catch (err: any) {
      console.error('Error parsing wine label with Gemini:', err);
      return res.status(500).json({
        error: formatGeminiErrorMessage(err),
      });
    }
  });

  // POST /api/ask-cellar
  app.post('/api/ask-cellar', async (req, res) => {
    try {
      const { query, bottles, focusBottleId } = req.body ?? {};

      if (typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'A cellar question is required.' });
      }
      const trimmedQuery = query.trim();
      if (trimmedQuery.length > 500) {
        return res.status(400).json({ error: 'Question must be 500 characters or fewer.' });
      }
      if (!Array.isArray(bottles)) {
        return res.status(400).json({ error: 'bottles array is required.' });
      }
      if (bottles.length > 500) {
        return res.status(400).json({ error: 'A maximum of 500 bottles can be queried at once.' });
      }

      if (bottles.length === 0) {
        return res.json({
          lead: 'Your cellar is empty right now. Add bottles to your racks or staging shelf to build a pull sheet.',
          picks: [],
          refinements: [],
        });
      }

      const validBottleIds = new Set<string>();
      const compactBottles = bottles
        .filter((b: any) => b && typeof b.id === 'string' && b.id.trim().length > 0)
        .map((b: any) => {
          const id = b.id.trim();
          validBottleIds.add(id);
          return {
            id,
            producer: typeof b.producer === 'string' ? b.producer.slice(0, 120) : '',
            wineName: typeof b.wineName === 'string' ? b.wineName.slice(0, 120) : '',
            vintage: String(b.vintage ?? 'NV').trim().slice(0, 16),
            varietal: typeof b.varietal === 'string' ? b.varietal.slice(0, 80) : '',
            style: typeof b.style === 'string' ? b.style.slice(0, 80) : '',
            region: typeof b.region === 'string' ? b.region.slice(0, 100) : '',
            drinkingWindow: typeof b.drinkingWindow === 'string' ? b.drinkingWindow.slice(0, 40) : '',
            slotLabel: typeof b.slotLabel === 'string' ? b.slotLabel.slice(0, 60) : '',
            notes: typeof b.notes === 'string' ? b.notes.slice(0, 220) : '',
          };
        });

      if (compactBottles.length === 0) {
        return res.json({
          lead: 'No active bottles with valid IDs were found in your cellar.',
          picks: [],
          refinements: [],
        });
      }

      const currentYear = new Date().getFullYear();
      const isFocusedPairing =
        typeof focusBottleId === 'string' && validBottleIds.has(focusBottleId);
      const focusBottle = isFocusedPairing
        ? compactBottles.find((b) => b.id === focusBottleId)
        : null;

      const systemInstruction = isFocusedPairing
        ? [
            `You are a practical head sommelier giving focused food pairing and serving advice for ONE specific bottle in a private collector's cellar in ${currentYear}.`,
            'Use plain, grounded culinary and cellar language. Never use AI filler or pleasantries like "Great question!", "Sure!", or "I\'d be happy to help".',
            'Do NOT recommend other wines or return any bottle picks — focus exclusively on pairing food with and serving THIS specific bottle.',
            'Keep "lead" to 1-2 tight sentences covering the wine\'s profile and practical serving advice (serving temperature, decanting time if helpful, or readiness).',
            'Return 3 to 4 concrete food pairing ideas in "pairings". Each item needs a specific "dish" (e.g., "Herb-crusted rack of lamb", "Aged Comté & fig crostini") and a crisp 1-line "reason" explaining why it matches this bottle\'s structure, acidity, or flavor.',
            'Provide 2 to 3 short food-pairing follow-up "refinements" (2-5 words each, e.g., "Weeknight dinner ideas", "Cheese & charcuterie", "Vegetarian pairings").',
          ].join(' ')
        : [
            `You are a practical head sommelier preparing a concise Cellar Pull Sheet for a private collector in ${currentYear}.`,
            'Use plain, grounded cellar language. Never use AI filler or pleasantries like "Great question!", "Sure!", or "I\'d be happy to help".',
            'Recommend ONLY bottles present in the provided inventory JSON using their exact "id" string as "bottleId". Never invent or suggest wines not in the list.',
            'Return 1 to 4 picks (fewer if fewer genuinely fit). For each pick, provide a crisp 1-line "reason" covering pairing fit, structure, or drinking-window readiness.',
            'Keep "lead" to 1-2 tight sentences of direct sommelier guidance.',
            'Provide 2 to 3 short follow-up "refinements" (2-5 words each, e.g., "No decanting needed", "Something lighter", "Open peaking bottles first").',
          ].join(' ');

      const userPrompt = isFocusedPairing
        ? `Collector request: "${trimmedQuery}"\n\nTarget bottle to pair:\n${JSON.stringify(focusBottle)}`
        : `Collector request: "${trimmedQuery}"\n\nCellar inventory (${compactBottles.length} bottles):\n${JSON.stringify(compactBottles)}`;

      const responseSchema = isFocusedPairing
        ? {
            type: Type.OBJECT,
            properties: {
              lead: { type: Type.STRING },
              pairings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dish: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['dish', 'reason'],
                },
              },
              refinements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['lead', 'pairings', 'refinements'],
          }
        : {
            type: Type.OBJECT,
            properties: {
              lead: { type: Type.STRING },
              picks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    bottleId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['bottleId', 'reason'],
                },
              },
              refinements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['lead', 'picks', 'refinements'],
          };

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.3,
          maxOutputTokens: 1000,
        },
      });

      const outputText = response?.text;
      if (!outputText) {
        throw new Error('Gemini returned an empty response.');
      }

      const parsed = JSON.parse(outputText);
      const seenIds = new Set<string>();
      const groundedPicks = isFocusedPairing
        ? []
        : (Array.isArray(parsed?.picks) ? parsed.picks : [])
            .filter((pick: any) => {
              if (!pick || typeof pick.bottleId !== 'string' || !validBottleIds.has(pick.bottleId)) {
                return false;
              }
              if (seenIds.has(pick.bottleId)) {
                return false;
              }
              seenIds.add(pick.bottleId);
              return true;
            })
            .slice(0, 4)
            .map((pick: any) => ({
              bottleId: pick.bottleId,
              reason: typeof pick.reason === 'string' ? pick.reason.trim() : '',
            }));

      const groundedPairings = isFocusedPairing
        ? (Array.isArray(parsed?.pairings) ? parsed.pairings : [])
            .filter(
              (item: any) =>
                item &&
                typeof item.dish === 'string' &&
                item.dish.trim().length > 0
            )
            .slice(0, 5)
            .map((item: any) => ({
              dish: item.dish.trim(),
              reason: typeof item.reason === 'string' ? item.reason.trim() : '',
            }))
        : [];

      const refinements = (Array.isArray(parsed?.refinements) ? parsed.refinements : [])
        .filter((r: any) => typeof r === 'string' && r.trim().length > 0)
        .map((r: string) => r.trim())
        .slice(0, 3);

      const lead =
        typeof parsed?.lead === 'string' && parsed.lead.trim()
          ? parsed.lead.trim()
          : isFocusedPairing
          ? 'Pairing and serving guidance for this bottle.'
          : groundedPicks.length > 0
          ? 'Recommended pulls from your cellar.'
          : 'No bottles in your current cellar match that request closely.';

      return res.json({
        lead,
        picks: groundedPicks,
        pairings: groundedPairings,
        refinements,
      });
    } catch (err: any) {
      console.error('Error in /api/ask-cellar:', err);
      return res.status(500).json({
        error: formatGeminiErrorMessage(err),
      });
    }
  });

  // POST /api/search-label-candidates
  app.post('/api/search-label-candidates', async (req, res) => {
    try {
      const { producer, wineName, varietal, customQuery } = req.body;

      if (!process.env.SERPER_API_KEY || !process.env.SERPER_API_KEY.trim()) {
        return res.status(400).json({
          success: false,
          candidates: [],
          error: 'SERPER_API_KEY is not configured in environment secrets.',
        });
      }

      const executeSerper = async (q: string): Promise<string[]> => {
        const response = await fetch('https://google.serper.dev/images', {
          method: 'POST',
          headers: {
            'X-API-KEY': process.env.SERPER_API_KEY!.trim(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ q, num: 6 }),
        });
        if (!response.ok) return [];
        const data: any = await response.json();
        return (data.images || [])
          .map((img: any) => img.imageUrl || img.thumbnailUrl)
          .filter(Boolean);
      };

      // 1. If user typed or edited a search in the UI, use their exact query
      if (customQuery && customQuery.trim()) {
        const cleanCustom = customQuery.trim();
        const results = await executeSerper(`${cleanCustom} wine bottle`);
        const unique = Array.from(new Set(results)).slice(0, 4);
        return res.json({ success: true, candidates: unique });
      }

      if (!producer) {
        return res.status(400).json({ error: 'Producer name is required.' });
      }

      const cleanProducer = producer.trim();
      const secondary = (wineName || varietal || '').trim();

      // 2. TIER 1: Strict quotes around producer and cuvée/varietal + "wine"
      // Example: "Whitman Cellars" "Killer Cab" wine  OR  "Loop de Loop" "Tannat" wine
      const tier1Query =
        secondary && secondary.toLowerCase() !== cleanProducer.toLowerCase()
          ? `"${cleanProducer}" "${secondary}" wine`
          : `"${cleanProducer}" wine bottle label`;

      let candidates = await executeSerper(tier1Query);

      // 3. TIER 2: Fallback if cuvée was too narrow (Producer + Wine bottle)
      // Example: "Jacob Williams" "Cabernet" wine
      if (candidates.length === 0 && secondary) {
        const firstWordOfSecondary = secondary.split(' ')[0];
        const tier2Query = `"${cleanProducer}" ${firstWordOfSecondary} wine bottle`;
        candidates = await executeSerper(tier2Query);
      }

      const unique = Array.from(new Set(candidates)).slice(0, 4);
      return res.json({ success: true, candidates: unique });
    } catch (err: any) {
      console.error('Error in search-label-candidates:', err);
      return res.status(500).json({ error: 'Failed to search for label candidates.' });
    }
  });

  // POST /api/proxy-label-image
  app.post('/api/proxy-label-image', async (req, res) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const { imageUrl } = req.body;
      if (!imageUrl) {
        return res.status(400).json({ error: 'imageUrl is required.' });
      }

      if (!isValidPublicImageUrl(imageUrl)) {
        return res.status(400).json({ error: 'Invalid or restricted image URL.' });
      }

      const response = await fetch(imageUrl, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
      });

      if (!response.ok) {
        return res.status(response.status).json({
          error: `Source image host returned HTTP ${response.status}`,
        });
      }

      const rawContentType = response.headers.get('content-type') || '';
      const mimeMatch = rawContentType.trim().match(/^(image\/[a-z0-9.+-]+)(?:\s*;|$)/i);
      if (!mimeMatch) {
        return res.status(400).json({ error: 'Requested URL did not return a valid image type.' });
      }
      const cleanMimeType = mimeMatch[1];

      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength, 10) > 15 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image exceeds maximum allowed size of 15MB.' });
      }

      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > 15 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image exceeds maximum allowed size of 15MB.' });
      }

      const base64 = Buffer.from(arrayBuffer).toString('base64');
      const dataUrl = `data:${cleanMimeType};base64,${base64}`;

      return res.json({ success: true, dataUrl });
    } catch (err: any) {
      console.error('Error proxying label image:', err);
      const isTimeout = err.name === 'AbortError';
      return res.status(500).json({
        error: isTimeout
          ? 'Image host timed out. Please try another candidate.'
          : 'Failed to download selected label image.',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Mount Vite dev middleware or serve production assets
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CellarSync AI server running at http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup failure:', err);
  process.exit(1);
});
