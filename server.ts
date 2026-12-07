import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// ============================================================================
// VIP SYSTEM 2.0 — Server Session, 20 Single-Use Promo Codes & Persistent Store
// ============================================================================
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'mb_session';
const VIP_DURATION_DAYS = 30;
const VIP_DURATION_MS = VIP_DURATION_DAYS * 24 * 60 * 60 * 1000;
const VIP_STORE_DIR = path.resolve(process.cwd(), '.data');
const VIP_STORE_FILE = path.join(VIP_STORE_DIR, 'vip-store.json');

const VIP_PROMO_CODES = new Set<string>([
  'MBVIP-7KQ2-X9PA',
  'MBVIP-4NRT-8WLC',
  'MBVIP-9FKA-2MZD',
  'MBVIP-6PXY-5HVB',
  'MBVIP-3LQW-7NRA',
  'MBVIP-8ZMC-4KTP',
  'MBVIP-2HVD-9XLF',
  'MBVIP-5RNB-3QWA',
  'MBVIP-1KZT-6PXM',
  'MBVIP-7WFA-2LQC',
  'MBVIP-9NXP-5VKR',
  'MBVIP-4QMD-8ZTA',
  'MBVIP-6LWC-1HYP',
  'MBVIP-3XRA-7KND',
  'MBVIP-8PVB-2FQM',
  'MBVIP-5ZLK-9WCA',
  'MBVIP-2NHT-4XRP',
  'MBVIP-7MCD-3QVF',
  'MBVIP-1XKW-6ZNA',
  'MBVIP-9RTA-5LHP',
]);

interface VipSubscriptionRecord {
  plan: '30days';
  activatedAt: string;
  expiresAt: string;
  promoCode: string;
}

interface UsedPromoRecord {
  accountKey: string;
  usedAt: string;
}

const vipByAccountMap = new Map<string, VipSubscriptionRecord>();
const usedPromoCodesMap = new Map<string, UsedPromoRecord>();

function loadVipStore() {
  try {
    if (!fs.existsSync(VIP_STORE_FILE)) return;
    const raw = fs.readFileSync(VIP_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (parsed && typeof parsed === 'object') {
      if (parsed.subscriptions && typeof parsed.subscriptions === 'object') {
        for (const [accKey, sub] of Object.entries<any>(parsed.subscriptions)) {
          if (sub && typeof sub.expiresAt === 'string' && Date.parse(sub.expiresAt) > now) {
            vipByAccountMap.set(accKey, {
              plan: '30days',
              activatedAt: String(sub.activatedAt || new Date(now).toISOString()),
              expiresAt: sub.expiresAt,
              promoCode: String(sub.promoCode || ''),
            });
          }
        }
      }
      if (parsed.usedCodes && typeof parsed.usedCodes === 'object') {
        for (const [code, rec] of Object.entries<any>(parsed.usedCodes)) {
          if (VIP_PROMO_CODES.has(code) && rec && typeof rec.accountKey === 'string') {
            usedPromoCodesMap.set(code, {
              accountKey: rec.accountKey,
              usedAt: String(rec.usedAt || new Date(now).toISOString()),
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Failed to load VIP store:', err);
  }
}

function saveVipStore() {
  try {
    fs.mkdirSync(VIP_STORE_DIR, { recursive: true });
    const payload = {
      subscriptions: Object.fromEntries(vipByAccountMap.entries()),
      usedCodes: Object.fromEntries(usedPromoCodesMap.entries()),
    };
    const tmpFile = `${VIP_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpFile, VIP_STORE_FILE);
  } catch (err) {
    console.error('Failed to persist VIP store:', err);
  }
}

loadVipStore();

function signSessionToken(user: any): string {
  const payload = {
    user,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token?: string | null): any | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.user || null;
  } catch {
    return null;
  }
}

function signVipStreamToken(accountKey: string, ttlSeconds = 7200): string {
  const payload = {
    accountKey,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`stream:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyVipStreamToken(token?: string | null): string | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`stream:${encoded}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed?.exp || parsed.exp < Math.floor(Date.now() / 1000) || typeof parsed.accountKey !== 'string') {
      return null;
    }
    return parsed.accountKey;
  } catch {
    return null;
  }
}

function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(res: express.Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=604800`
  );
}

function clearSessionCookie(res: express.Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0`
  );
}

function buildAccountKey(provider: string, email?: string, sub?: string): string {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (provider === 'apple' && sub) return `apple:${sub}`;
  if (cleanEmail) return `${provider}:${cleanEmail}`;
  return `${provider}:${sub || 'anonymous'}`;
}

function isAccountVipActive(accountKey: string): VipSubscriptionRecord | null {
  const vip = vipByAccountMap.get(accountKey);
  if (!vip) return null;
  if (Date.parse(vip.expiresAt) <= Date.now()) {
    vipByAccountMap.delete(accountKey);
    saveVipStore();
    return null;
  }
  return vip;
}

function enrichUserWithVip(rawUser: any) {
  if (!rawUser || typeof rawUser !== 'object') return rawUser;
  const provider = String(rawUser.provider || 'email');
  const accountKey =
    typeof rawUser.accountKey === 'string' && rawUser.accountKey
      ? rawUser.accountKey
      : buildAccountKey(provider, rawUser.email);

  const vip = isAccountVipActive(accountKey);
  const active = Boolean(vip);
  const remainingDays =
    active && vip
      ? Math.max(1, Math.ceil((Date.parse(vip.expiresAt) - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  return {
    ...rawUser,
    accountKey,
    isPremium: active,
    premiumPlan: active ? vip?.plan : undefined,
    premiumExpiresAt: active ? vip?.expiresAt : undefined,
    remainingDays,
    activeApi: active ? 'vip' : 'kodik',
  };
}

function getAuthenticatedUserFromRequest(req: express.Request): any | null {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME] || '';
  const sessionUser = verifySessionToken(bearerToken || cookieToken);
  return sessionUser ? enrichUserWithVip(sessionUser) : null;
}


// Initialize Gemini API client
let aiClient: GoogleGenAI | null = null;

function getAi() {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

const GEMINI_MODEL = 'gemini-4-hydrogen';
const KODIK_PUBLIC_TOKEN = '447d179e875efe44217f20d1ee2146be';

// Health & API status endpoints
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', brand: 'MB UNIVERSE', timestamp: new Date().toISOString() });
});

app.get('/api/status', (_req, res) => {
  const isKeyConfigured = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  res.json({
    status: 'ok',
    brand: 'MB UNIVERSE',
    apiKeyConfigured: isKeyConfigured,
    model: GEMINI_MODEL,
    connectedApis: ['Kodik API', 'Shikimori GraphQL (15 000+)', 'AniList GraphQL', 'Kinobox', 'Gemini 4'],
    timestamp: new Date().toISOString(),
  });
});

// Live check of connected APIs for Admin dashboard
app.get('/api/apis/status', async (_req, res) => {
  const checkUrl = async (name: string, url: string, init?: RequestInit) => {
    const start = Date.now();
    try {
      const r = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(3000),
        headers: { 'User-Agent': 'MB-UNIVERSE/3.0', ...(init?.headers || {}) },
      });
      return { name, ok: r.ok || r.status < 500, status: r.status, latencyMs: Date.now() - start };
    } catch {
      return { name, ok: false, status: 0, latencyMs: Date.now() - start };
    }
  };

  const results = await Promise.all([
    checkUrl(
      'Kodik API (Все озвучки)',
      `https://kodik-api.com/get-player?token=${KODIK_PUBLIC_TOKEN}&shikimoriID=52991&url=https://shikimori.one`
    ),
    checkUrl('Shikimori API (15 000+)', 'https://shikimori.io/api/animes?limit=1'),
    checkUrl('AniList GraphQL API', 'https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ Media(id: 16498) { id } }' }),
    }),
    checkUrl('Kinobox API (Резерв)', 'https://kinobox.tv/api/players?shikimori=52991'),
  ]);

  res.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    apis: results,
    timestamp: new Date().toISOString(),
  });
});

const FALLBACK_POSTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#0f0c1d"/></linearGradient></defs><rect width="300" height="420" fill="url(#g)"/><circle cx="150" cy="180" r="46" fill="#7c3aed" opacity="0.25"/><text x="150" y="190" text-anchor="middle" fill="#c4b5fd" font-family="sans-serif" font-size="22" font-weight="bold">MB</text><text x="150" y="245" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="13">MB UNIVERSE</text></svg>`;
const imageCache = new Map<string, { buf: Buffer; contentType: string; ts: number }>();

// Reliable Image Proxy for Shikimori / AniList / MAL posters (prevents 403/ddos-guard/broken cards)
app.get('/api/img', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(FALLBACK_POSTER_SVG);
    return;
  }

  let normalized = rawUrl;
  if (normalized.startsWith('/')) {
    normalized = `https://shikimori.io${normalized}`;
  }

  const allowedHosts = ['shikimori.io', 'shikimori.one', 's4.anilist.co', 'cdn.myanimelist.net'];
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(FALLBACK_POSTER_SVG);
    return;
  }

  if (!allowedHosts.some((h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`))) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(FALLBACK_POSTER_SVG);
    return;
  }

  if (normalized.includes('missing_original') || normalized.includes('missing_x96')) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(FALLBACK_POSTER_SVG);
    return;
  }

  const cached = imageCache.get(normalized);
  if (cached && Date.now() - cached.ts < 86400_000) {
    res.setHeader('Content-Type', cached.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(cached.buf);
    return;
  }

  try {
    const imgRes = await fetch(normalized, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'MB-UNIVERSE/3.0',
        Accept: 'image/webp,image/jpeg,image/png,*/*',
      },
    });
    const ct = imgRes.headers.get('content-type') || '';
    if (!imgRes.ok || !ct.startsWith('image/')) {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(FALLBACK_POSTER_SVG);
      return;
    }
    const arrayBuf = await imgRes.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (imageCache.size > 400) {
      const oldestKey = imageCache.keys().next().value;
      if (oldestKey) imageCache.delete(oldestKey);
    }
    imageCache.set(normalized, { buf, contentType: ct, ts: Date.now() });
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(FALLBACK_POSTER_SVG);
  }
});

// AI Chat endpoint (AI Сенсей MB UNIVERSE)
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, history = [], currentAnime } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Пожалуйста, введите сообщение' });
      return;
    }

    const ai = getAi();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не обнаружен в окружении. Пожалуйста, подключите ключ в панели Secrets.',
        apiKeyMissing: true,
      });
      return;
    }

    let systemInstruction = `Ты — Сенсей MB UNIVERSE, дружелюбный и невероятно эрудированный ассистент по аниме, манге и японской культуре.
Ты помогаешь пользователям:
1. Подбирать тайтлы под любое настроение, жанр или похожие на любимые работы.
2. Объяснять хронологию просмотра сложных франшиз (Fate, Monogatari, Steins;Gate и т.д.).
3. Разбирать лор, персонажей и сюжеты БЕЗ нежелательных спойлеров (если есть спойлер — предупреждай заранее).
4. Давать объективную оценку, плюсы и минусы тайтла.
Всегда отвечай вежливо, структурированно, используй форматирование (жирный текст для названий, маркированные списки) и эмодзи. Отвечай на русском языке.`;

    if (currentAnime) {
      systemInstruction += `\nВ данный момент пользователь просматривает тайтл: "${currentAnime.title}" (${currentAnime.titleRomaji || ''}), жанры: ${currentAnime.genres?.join(', ')}, рейтинг: ${currentAnime.rating}, студия: ${currentAnime.studio}. Если вопрос связан с этим тайтлом, учитывай эти данные.`;
    }

    const contents: any[] = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-6)) {
        if (item.role === 'user') {
          contents.push({ role: 'user', parts: [{ text: item.content }] });
        } else if (item.role === 'model' || item.role === 'assistant') {
          contents.push({ role: 'model', parts: [{ text: item.content }] });
        }
      }
    }

    contents.push({ role: 'user', parts: [{ text: message }] });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
      },
    });

    res.json({
      reply: response.text || 'Сенсей задумался... Попробуйте задать вопрос иначе!',
    });
  } catch (error: any) {
    console.error('Error in /api/ai/chat:', error);
    res.status(500).json({
      error: error?.message || 'Ошибка генерации ответа AI. Проверьте подключение API ключа.',
    });
  }
});

// AI Smart Recommendations endpoint
app.post('/api/ai/recommend', async (req, res) => {
  try {
    const { query, preferredGenres, mood } = req.body;
    const ai = getAi();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не обнаружен в окружении. Проверьте конфигурацию ключа.',
        apiKeyMissing: true,
      });
      return;
    }

    const prompt = `Порекомендуй 4-6 лучших аниме тайтлов по запросу пользователя: "${query || 'Что-то захватывающее с отличным сюжетом'}".
Предпочтительные жанры: ${preferredGenres?.join(', ') || 'Любые'}.
Настроение: ${mood || 'Любое'}.
Верни ответ строго в формате JSON со списком рекомендаций.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Русское название' },
              titleRomaji: { type: Type.STRING, description: 'Ромадзи/Английское название' },
              year: { type: Type.INTEGER },
              rating: { type: Type.NUMBER, description: 'Оценка от 1 до 10' },
              genres: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              whyWatch: { type: Type.STRING, description: 'Почему стоит посмотреть (2-3 предложения)' },
              matchReason: { type: Type.STRING, description: 'Чем подходит под запрос' },
              episodesCount: { type: Type.INTEGER },
            },
            required: ['title', 'titleRomaji', 'year', 'rating', 'genres', 'whyWatch', 'matchReason'],
          },
        },
      },
    });

    let items = [];
    try {
      items = JSON.parse(response.text || '[]');
    } catch {
      items = [];
    }

    res.json({ recommendations: items });
  } catch (error: any) {
    console.error('Error in /api/ai/recommend:', error);
    res.status(500).json({ error: error?.message || 'Не удалось получить AI рекомендации' });
  }
});

// AI Anime Analysis endpoint
app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { anime } = req.body;
    if (!anime?.title) {
      res.status(400).json({ error: 'Anime data is required' });
      return;
    }

    const ai = getAi();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не найден в окружении.',
        apiKeyMissing: true,
      });
      return;
    }

    const prompt = `Сделай краткий и ёмкий анализ аниме "${anime.title}" (${anime.titleRomaji || ''}).
Жанры: ${anime.genres?.join(', ') || 'N/A'}.
Описание: ${anime.description || 'N/A'}.

Верни JSON с анализом:
- spoilerFreePitch: краткая цепляющая суть без спойлеров (2 предложения)
- keyStrengths: список из 3 ключевых сильных сторон
- targetAudience: кому точно понравится
- pacingNote: темп повествования (динамичный / неспешный и т.д.)
- verdict: итоговый вердикт Сенсея (1 предложение)`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            spoilerFreePitch: { type: Type.STRING },
            keyStrengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            targetAudience: { type: Type.STRING },
            pacingNote: { type: Type.STRING },
            verdict: { type: Type.STRING },
          },
          required: ['spoilerFreePitch', 'keyStrengths', 'targetAudience', 'pacingNote', 'verdict'],
        },
      },
    });

    const analysis = JSON.parse(response.text || '{}');
    res.json({ analysis });
  } catch (error: any) {
    console.error('Error in /api/ai/analyze:', error);
    res.status(500).json({ error: error?.message || 'Не удалось проанализировать тайтл' });
  }
});

// Curated Top Anime Catalog with verified Shikimori IDs & verified working posters
const animeCatalog: any[] = [
  {
    id: 'mushoku3',
    title: 'Реинкарнация безработного: История о приключениях в другом мире 3',
    titleRomaji: 'Mushoku Tensei III: Isekai Ittara Honki Dasu',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx178789-hNXjKFzUq7mk.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/178789-9nHWmoRLlcLu.jpg',
    rating: 8.7,
    viewsCount: '14 200',
    year: 2026,
    status: 'Онгоинг',
    type: 'ТВ Сериал',
    season: 3,
    genres: ['Фэнтези', 'Приключения', 'Драма', 'Исекай'],
    description: 'Новая долгожданная глава путешествия Рудеуса Грейрата. Впереди — опаснейшие экспедиции, столкновения с древними божествами и судьбоносный выбор во имя спасения семьи.',
    studio: 'Studio Bind',
    episodesCount: 14,
    currentEpisodes: 14,
    shikimoriId: '59193',
    kinopoiskId: '5426917',
    isOngoing: true,
    popularity: 100,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: true,
  },
  {
    id: 'jojo-sbr',
    title: 'Невероятное приключение ДжоДжо: Гонка «Стальной шар»',
    titleRomaji: 'JoJo no Kimyou na Bouken: Steel Ball Run',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx190327-riJNCFL7w9y4.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/190327-bXr8tFZUdxOw.jpg',
    rating: 9.0,
    viewsCount: '24 055',
    year: 2026,
    status: 'Онгоинг',
    type: 'ТВ Сериал',
    season: 7,
    genres: ['Экшен', 'Приключения', 'Сверхъестественное'],
    description: '1890 год. Легендарная трансамериканская конная гонка «Стальной шар» от Сан-Диего до Нью-Йорка с призовым фондом 50 миллионов долларов, таящая в себе поиск Святых Мощей.',
    studio: 'David Production',
    episodesCount: 12,
    currentEpisodes: 1,
    shikimoriId: '61469',
    isOngoing: true,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: true,
  },
  {
    id: 'bleach-sennen',
    title: 'Блич: Тысячелетняя кровавая война — Конфликт',
    titleRomaji: 'Bleach: Sennen Kessen-hen - Soukoku-tan',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx169755-Rqb7MjnzdTc6.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/169755-hCWjp9ajjMYV.jpg',
    rating: 9.0,
    viewsCount: '41 587',
    year: 2024,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 3,
    genres: ['Экшен', 'Сёнен', 'Сверхъестественное'],
    description: 'Решающая фаза столкновения Общества Душ с армией Квинси во главе с Яхве. Ичиго Куросаки обретает истинную форму занпакто.',
    studio: 'Studio Pierrot',
    episodesCount: 14,
    currentEpisodes: 14,
    shikimoriId: '56784',
    kinopoiskId: '5224345',
    isOngoing: false,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: true,
  },
  {
    id: 'grandblue3',
    title: 'Необъятный океан 3',
    titleRomaji: 'Grand Blue Season 3',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx199111-gBSuBG61ElcW.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/199111-Z8y9awn2Zb6v.jpg',
    rating: 8.9,
    viewsCount: '98 420',
    year: 2026,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 3,
    genres: ['Комедия', 'Повседневность'],
    description: 'Продолжение невероятных студенческих приключений Иори и его друзей в клубе дайвинга Peek-a-Boo.',
    studio: 'Zero-G',
    episodesCount: 12,
    currentEpisodes: 12,
    shikimoriId: '62542',
    isOngoing: false,
    popularity: 100,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: true,
  },
  {
    id: 'naruto-shippuden',
    title: 'Наруто: Ураганные хроники',
    titleRomaji: 'Naruto: Shippuuden',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1735-kGfVm0YqCPcu.png',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/1735.jpg',
    rating: 8.8,
    viewsCount: '215 400',
    year: 2007,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 2,
    genres: ['Экшен', 'Приключения', 'Сёнен'],
    description: 'Спустя два с половиной года тренировок с Дзирайей Наруто Удзумаки возвращается в Коноху, чтобы спасти своего друга Саскэ и защитить деревню от Акацуки.',
    studio: 'Studio Pierrot',
    episodesCount: 500,
    currentEpisodes: 500,
    shikimoriId: '1735',
    kinopoiskId: '433703',
    isOngoing: false,
    popularity: 100,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'frieren',
    title: 'Провожающая в последний путь Фрирен',
    titleRomaji: 'Sousou no Frieren',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-qQTzQnEJJ3oB.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivXNJ23SM1xB.jpg',
    rating: 9.3,
    viewsCount: '70 931',
    year: 2023,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Фэнтези', 'Приключения', 'Драма'],
    description: 'Эльфийская волшебница Фрирен после победы над Владыкой Демонов отправляется в новое неспешное путешествие, чтобы понять природу человеческих чувств и быстротечность жизни.',
    studio: 'Madhouse',
    episodesCount: 28,
    currentEpisodes: 28,
    shikimoriId: '52991',
    kinopoiskId: '5034639',
    isOngoing: false,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: false,
    isPopularNew: true,
  },
  {
    id: 'rezero',
    title: 'Re:Zero. Жизнь с нуля в альтернативном мире',
    titleRomaji: 'Re:Zero kara Hajimeru Isekai Seikatsu',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21355-wRVUrGxpvIQQ.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21355-f9SjOfEJMk5P.jpg',
    rating: 9.1,
    viewsCount: '54 911',
    year: 2016,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Драма', 'Фэнтези', 'Триллер', 'Психологическое'],
    description: 'Субару Нацуки попадает в фэнтезийный мир и обнаруживает способность «Посмертного возвращения» — возвращаться во времени назад в момент своей гибели.',
    studio: 'White Fox',
    episodesCount: 25,
    currentEpisodes: 25,
    shikimoriId: '31240',
    kinopoiskId: '984361',
    isOngoing: false,
    popularity: 97,
    isTop100: true,
    isPopularAllTime: false,
    isPopularNew: true,
  },
  {
    id: 'onepiece',
    title: 'Ван-Пис',
    titleRomaji: 'One Piece',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21-ELSYx3yMPcKM.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-wf37VakJmZqs.jpg',
    rating: 8.7,
    viewsCount: '48 460',
    year: 1999,
    status: 'Онгоинг',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Приключения', 'Комедия', 'Экшен', 'Сёнен'],
    description: 'Монки Д. Луффи и его команда Пиратов Соломенной Шляпы бороздят Гранд Лайн в поисках легендарного сокровища «Ван-Пис», оставленного Королем Пиратов Гол Д. Роджером.',
    studio: 'Toei Animation',
    episodesCount: 1125,
    currentEpisodes: 1122,
    shikimoriId: '21',
    kinopoiskId: '433703',
    isOngoing: true,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'supermarket',
    title: 'История о перекуре за супермаркетом',
    titleRomaji: 'Super no Ura de Yani Suu Futari',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx196187-0dgFi2CPp3xn.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/196187-Z9dV6uotmKjM.jpg',
    rating: 8.3,
    viewsCount: '15 839',
    year: 2026,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Повседневность', 'Комедия', 'Романтика'],
    description: 'Уставший офисный служащий Сасаки находит утешение в общении с загадочной девушкой Таямой в курильной зоне позади круглосуточного супермаркета.',
    studio: 'Asahi Production',
    episodesCount: 12,
    currentEpisodes: 12,
    shikimoriId: '62076',
    isOngoing: false,
    popularity: 92,
    isTop100: false,
    isPopularAllTime: true,
    isPopularNew: true,
  },
  {
    id: 'deathnote',
    title: 'Тетрадь смерти',
    titleRomaji: 'Death Note',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1535-kUgkcrfOrkUM.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/1535.jpg',
    rating: 8.6,
    viewsCount: '177 211',
    year: 2006,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Психологическое', 'Сверхъестественное', 'Триллер'],
    description: 'Гениальный старшеклассник Лайт Ягами находит тетрадь бога смерти Рюка. Записывая имена преступников, он решает создать идеальный мир без зла, но на его след выходит гений L.',
    studio: 'Madhouse',
    episodesCount: 37,
    currentEpisodes: 37,
    shikimoriId: '1535',
    kinopoiskId: '408876',
    isOngoing: false,
    popularity: 100,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'aot',
    title: 'Атака титанов',
    titleRomaji: 'Shingeki no Kyojin',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498-buvcRTBx4NSm.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/16498-8jpFCOcDmneX.jpg',
    rating: 8.6,
    viewsCount: '162 559',
    year: 2013,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Экшен', 'Драма', 'Фэнтези', 'Военное'],
    description: 'Человечество укрылось за огромными каменными стенами от кровожадных гигантов-людоедов. Когда стена пробита, юный Эрен Йегер клянется стереть всех титанов с лица земли.',
    studio: 'Wit Studio',
    episodesCount: 25,
    currentEpisodes: 25,
    shikimoriId: '16498',
    kinopoiskId: '748555',
    isOngoing: false,
    popularity: 100,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'jujutsu',
    title: 'Магическая битва',
    titleRomaji: 'Jujutsu Kaisen',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx113415-LHBAeoZDIsnF.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/113415-jQBSkxWAAk83.jpg',
    rating: 8.6,
    viewsCount: '121 109',
    year: 2020,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Экшен', 'Сверхъестественное', 'Сёнен'],
    description: 'Юдзи Итадори проглатывает палец Короля Проклятий Двуликого Сукуны, чтобы спасти друзей. Теперь он поступает в Токийский магический колледж, чтобы защищать мир от тьмы.',
    studio: 'MAPPA',
    episodesCount: 24,
    currentEpisodes: 24,
    shikimoriId: '40748',
    kinopoiskId: '1337482',
    isOngoing: false,
    popularity: 98,
    isTop100: true,
    isPopularAllTime: false,
    isPopularNew: true,
  },
  {
    id: 'dandadan',
    title: 'Дандадан',
    titleRomaji: 'Dandadan',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-60q1B6GK2Ghb.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-SpwPNAduszXl.jpg',
    rating: 8.7,
    viewsCount: '64 890',
    year: 2024,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Комедия', 'Сверхъестественное', 'Экшен', 'Романтика'],
    description: 'Момо Аясэ верит в духов, а Кэн Такакура (Окарун) — в пришельцев. Встреча с Турбо-бабкой и пришельцами Серпо переворачивает их жизни с ног на голову!',
    studio: 'Science SARU',
    episodesCount: 12,
    currentEpisodes: 12,
    shikimoriId: '57334',
    kinopoiskId: '5426180',
    isOngoing: false,
    popularity: 97,
    isTop100: false,
    isPopularAllTime: false,
    isPopularNew: true,
  },
  {
    id: 'sololeveling',
    title: 'Поднятие уровня в одиночку',
    titleRomaji: 'Ore dake Level Up na Ken',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquUd.png',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/151807-37yfQA3ym8PA.jpg',
    rating: 8.5,
    viewsCount: '89 200',
    year: 2024,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Экшен', 'Фэнтези', 'Приключения'],
    description: 'Сон Джин-у, самый слабый охотник E-ранга, получает уникальную способность «Система», позволяющую ему бесконечно повышать свой уровень силы.',
    studio: 'A-1 Pictures',
    episodesCount: 12,
    currentEpisodes: 12,
    shikimoriId: '52299',
    kinopoiskId: '4926555',
    isOngoing: false,
    popularity: 95,
    isTop100: true,
    isPopularAllTime: false,
    isPopularNew: false,
  },
  {
    id: 'slime',
    title: 'О моём перерождении в слизь',
    titleRomaji: 'Tensei shitara Slime Datta Ken',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101280-tDxCVJm714nt.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/101280-9t7J3774n955.jpg',
    rating: 8.4,
    viewsCount: '42 190',
    year: 2018,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Фэнтези', 'Комедия', 'Приключения'],
    description: 'Обычный служащий перерождается в мире меча и магии в виде слизи по имени Римуру Темпест и начинает создавать свою страну монстров.',
    studio: '8bit',
    episodesCount: 24,
    currentEpisodes: 24,
    shikimoriId: '37430',
    kinopoiskId: '1169623',
    isOngoing: false,
    popularity: 94,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'chainsawman',
    title: 'Человек-бензопила',
    titleRomaji: 'Chainsaw Man',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx127230-DdP4vAdssLoz.png',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/127230-o8IRwCGVr9KW.jpg',
    rating: 8.7,
    viewsCount: '115 400',
    year: 2022,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Экшен', 'Сверхъестественное', 'Сёнен'],
    description: 'Дэндзи — бедный парень, который зарабатывает охотой на демонов вместе со своим демоническим питомцем Почитой. Став гибридом Человека-бензопилы, он попадает в Бюро общественной безопасности.',
    studio: 'MAPPA',
    episodesCount: 12,
    currentEpisodes: 12,
    shikimoriId: '44511',
    kinopoiskId: '1439268',
    isOngoing: false,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
  {
    id: 'demonslayer',
    title: 'Клинок, рассекающий демонов',
    titleRomaji: 'Kimetsu no Yaiba',
    poster: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101922-WBsBl0ClmgYL.jpg',
    backdrop: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/101922-33MtJGsUSxga.jpg',
    rating: 8.8,
    viewsCount: '142 800',
    year: 2019,
    status: 'Вышел',
    type: 'ТВ Сериал',
    season: 1,
    genres: ['Экшен', 'Сверхъестественное', 'Сёнен'],
    description: 'Тандзиро Камадо становится истребителем демонов, чтобы отомстить за гибель семьи и вернуть человеческий облик своей сестре Нэдзуко.',
    studio: 'ufotable',
    episodesCount: 26,
    currentEpisodes: 26,
    shikimoriId: '38000',
    kinopoiskId: '1209376',
    isOngoing: false,
    popularity: 99,
    isTop100: true,
    isPopularAllTime: true,
    isPopularNew: false,
  },
];

// Caches
const kodikCache: Record<string, { link: string; found: boolean; translation?: string }> = {};
const anilibriaHlsCache: Record<string, { ts: number; episodes: any[] | null }> = {};
const seasonsCache: Record<string, { ts: number; seasons: any[] }> = {};
const catalogCache: Record<string, { ts: number; data: any }> = {};
const shikimoriDetailsCache: Record<string, any> = {};

const GENRE_NAME_TO_SHIKIMORI_ID: Record<string, string> = {
  Экшен: '1',
  Приключения: '2',
  Комедия: '4',
  Драма: '8',
  Фэнтези: '10',
  Романтика: '22',
  Фантастика: '24',
  Сёнен: '27',
  Повседневность: '36',
  Сверхъестественное: '37',
  Военное: '38',
  Психологическое: '40',
  Триллер: '41',
};

function proxyPosterUrl(raw?: string | null): string {
  if (!raw) return '/api/img';
  if (raw.includes('missing_original') || raw.includes('missing_x96')) return '/api/img';
  if (raw.startsWith('https://s4.anilist.co')) return raw;
  const full = raw.startsWith('/') ? `https://shikimori.io${raw}` : raw;
  return `/api/img?url=${encodeURIComponent(full)}`;
}

function mapShikimoriKind(kind?: string): string {
  switch (kind) {
    case 'movie':
      return 'Фильм';
    case 'ova':
      return 'OVA';
    case 'ona':
      return 'ONA';
    case 'special':
    case 'tv_special':
      return 'Спецвыпуск';
    default:
      return 'ТВ Сериал';
  }
}

function mapShikimoriStatus(status?: string): string {
  if (status === 'ongoing') return 'Онгоинг';
  if (status === 'anons') return 'Анонс';
  return 'Вышел';
}

function mapShikimoriAnime(item: any) {
  const posterRaw = item.poster?.originalUrl || item.poster?.mainUrl || item.image?.original || '';
  const poster = proxyPosterUrl(posterRaw);
  const epsTotal = Number(item.episodes) || Number(item.episodesAired) || Number(item.episodes_aired) || 12;
  const epsAired = Number(item.episodesAired) || Number(item.episodes_aired) || epsTotal;
  const year = item.airedOn?.year || (item.aired_on ? Number(String(item.aired_on).slice(0, 4)) : 2024) || 2024;
  const cleanDesc = (item.description || '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();

  return {
    id: `shiki_${item.id}`,
    title: item.russian || item.name || 'Аниме',
    titleRomaji: item.name || '',
    poster,
    backdrop: poster,
    rating: Number(item.score) || 7.5,
    year,
    status: mapShikimoriStatus(item.status),
    type: mapShikimoriKind(item.kind),
    genres: Array.isArray(item.genres)
      ? item.genres.map((g: any) => g.russian || g.name).filter(Boolean).slice(0, 4)
      : ['Аниме'],
    description: cleanDesc || 'Смотрите онлайн в HD качестве с выбором озвучек в плеере Kodik.',
    studio: Array.isArray(item.studios) && item.studios[0]?.name ? item.studios[0].name : 'Shikimori',
    episodesCount: epsTotal,
    currentEpisodes: epsAired || epsTotal,
    shikimoriId: String(item.id),
    isOngoing: item.status === 'ongoing',
    popularity: Math.min(99, Math.max(70, Math.round((Number(item.score) || 7.5) * 10))),
  };
}

// Helper: Fetch anime pages from Shikimori GraphQL (15,000+ anime database)
async function queryShikimoriGraphQL(opts: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  genre?: string;
  kind?: string;
  order?: string;
}) {
  const { page = 1, limit = 30, search, status, genre, kind, order = 'popularity' } = opts;
  const args: string[] = [`limit: ${limit}`, `page: ${page}`, `order: ${order}`, `censored: true`];
  if (search) args.push(`search: ${JSON.stringify(search)}`);
  if (status) args.push(`status: ${JSON.stringify(status)}`);
  if (genre) args.push(`genre: ${JSON.stringify(genre)}`);
  if (kind) args.push(`kind: ${JSON.stringify(kind)}`);

  const gql = `{
    animes(${args.join(', ')}) {
      id
      name
      russian
      kind
      score
      status
      episodes
      episodesAired
      airedOn { year }
      poster { originalUrl mainUrl }
      genres { russian }
      studios { name }
      description
    }
  }`;

  const r = await fetch('https://shikimori.io/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'MB-UNIVERSE/3.0' },
    body: JSON.stringify({ query: gql }),
    signal: AbortSignal.timeout(5000),
  });

  if (!r.ok) throw new Error(`Shikimori HTTP ${r.status}`);
  const json = await r.json();
  const list = Array.isArray(json?.data?.animes) ? json.data.animes : [];
  return list.map(mapShikimoriAnime);
}

// Helper: AniList GraphQL fallback (19,000+ anime database)
async function queryAniListGraphQL(opts: { page?: number; perPage?: number; search?: string; sort?: string }) {
  const { page = 1, perPage = 24, search, sort = 'POPULARITY_DESC' } = opts;
  const gql = `
    query ($page: Int, $perPage: Int, $search: String, $sort: [MediaSort]) {
      Page(page: $page, perPage: $perPage) {
        media(search: $search, type: ANIME, sort: $sort, isAdult: false) {
          id
          idMal
          title { romaji english native }
          coverImage { extraLarge large }
          bannerImage
          averageScore
          seasonYear
          episodes
          status
          format
          genres
          description(asHtml: false)
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;
  const r = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      query: gql,
      variables: { page, perPage, search: search || undefined, sort: [sort] },
    }),
    signal: AbortSignal.timeout(4500),
  });
  if (!r.ok) return [];
  const json = await r.json();
  const media = json?.data?.Page?.media || [];
  return media
    .filter((m: any) => Boolean(m.idMal))
    .map((m: any) => ({
      id: `shiki_${m.idMal}`,
      title: m.title?.english || m.title?.romaji || m.title?.native || 'Аниме',
      titleRomaji: m.title?.romaji || '',
      poster: m.coverImage?.extraLarge || m.coverImage?.large || '/api/img',
      backdrop: m.bannerImage || m.coverImage?.extraLarge || '',
      rating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.0,
      year: m.seasonYear || 2024,
      status: m.status === 'RELEASING' ? 'Онгоинг' : m.status === 'NOT_YET_RELEASED' ? 'Анонс' : 'Вышел',
      type: m.format === 'MOVIE' ? 'Фильм' : m.format === 'OVA' ? 'OVA' : 'ТВ Сериал',
      genres: (m.genres || []).slice(0, 4),
      description: (m.description || '').replace(/<[^>]+>/g, ''),
      studio: m.studios?.nodes?.[0]?.name || 'Studio',
      episodesCount: m.episodes || 12,
      currentEpisodes: m.episodes || 12,
      shikimoriId: String(m.idMal),
      isOngoing: m.status === 'RELEASING',
    }));
}

// Helper: Resolve Kodik API dynamically (get-player gives full multi-voiceover Kodik player)
async function resolveKodik(
  shikimoriId?: string,
  title?: string
): Promise<{ link: string; found: boolean; translation?: string } | null> {
  const cacheKey = `${shikimoriId || ''}_${title || ''}`;
  if (kodikCache[cacheKey]) return kodikCache[cacheKey];

  try {
    if (shikimoriId) {
      const pRes = await fetch(
        `https://kodik-api.com/get-player?token=${KODIK_PUBLIC_TOKEN}&shikimoriID=${encodeURIComponent(shikimoriId)}&url=https://shikimori.one`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (pRes.ok) {
        const pData = await pRes.json();
        if (pData?.found && pData?.link) {
          const link = pData.link.startsWith('http') ? pData.link : `https:${pData.link}`;
          const resolved = { link, found: true, translation: pData.translation };
          kodikCache[cacheKey] = resolved;
          return resolved;
        }
      }
    }
    return null;
  } catch (e) {
    console.warn('Kodik API lookup warning:', e);
  }
  return null;
}

// Endpoint: Get all seasons / parts / movies of a franchise by Shikimori ID
app.get('/api/anime/:shikimoriId/seasons', async (req, res) => {
  const rawId = String(req.params.shikimoriId || '').replace(/^shiki_/, '');
  if (!/^\d+$/.test(rawId)) {
    res.json({ seasons: [] });
    return;
  }

  const cached = seasonsCache[rawId];
  if (cached && Date.now() - cached.ts < 3600_000) {
    res.json({ seasons: cached.seasons });
    return;
  }

  try {
    const fRes = await fetch(`https://shikimori.io/api/animes/${rawId}/franchise`, {
      signal: AbortSignal.timeout(4000),
      headers: { 'User-Agent': 'MB-UNIVERSE/3.0' },
    });

    if (fRes.ok) {
      const fData = await fRes.json();
      const nodes = Array.isArray(fData?.nodes) ? fData.nodes : [];

      const ignoredKinds = new Set(['Клип', 'CM', 'PV', 'Музыка']);
      const filtered = nodes
        .filter((n: any) => !ignoredKinds.has(n.kind) && n.id)
        .sort((a: any, b: any) => (a.date || 9999999999) - (b.date || 9999999999));

      let tvCounter = 0;
      const seasons = filtered.map((n: any) => {
        const isTv = String(n.kind || '').includes('TV') || n.kind === 'ONA';
        if (isTv) tvCounter += 1;
        const seasonLabel = isTv
          ? `${tvCounter} сезон`
          : n.kind === 'Фильм'
          ? 'Фильм'
          : n.kind || 'Часть';

        return {
          id: `shiki_${n.id}`,
          shikimoriId: String(n.id),
          title: n.name || `Сезон ${tvCounter || 1}`,
          year: n.year || null,
          kind: n.kind || 'TV Сериал',
          poster: proxyPosterUrl(n.image_url),
          seasonLabel,
        };
      });

      seasonsCache[rawId] = { ts: Date.now(), seasons };
      res.json({ seasons });
      return;
    }
  } catch (e) {
    console.warn('Franchise lookup warning:', e);
  }

  // Fallback via Shikimori GraphQL related if REST franchise was rate-limited
  try {
    const gql = `{
      animes(ids: "${rawId}") {
        id
        russian
        name
        kind
        airedOn { year }
        poster { mainUrl }
        related {
          relationKind
          anime {
            id
            russian
            name
            kind
            airedOn { year }
            poster { mainUrl }
          }
        }
      }
    }`;
    const gRes = await fetch('https://shikimori.io/api/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'MB-UNIVERSE/3.0' },
      body: JSON.stringify({ query: gql }),
      signal: AbortSignal.timeout(4000),
    });
    if (gRes.ok) {
      const gJson = await gRes.json();
      const base = gJson?.data?.animes?.[0];
      if (base) {
        const map = new Map<string, any>();
        map.set(String(base.id), base);
        for (const rel of base.related || []) {
          if (rel.anime && ['prequel', 'sequel', 'full_story', 'parent_story'].includes(rel.relationKind)) {
            map.set(String(rel.anime.id), rel.anime);
          }
        }
        const sorted = Array.from(map.values()).sort(
          (a, b) => (a.airedOn?.year || 9999) - (b.airedOn?.year || 9999)
        );
        let tvIdx = 0;
        const seasons = sorted.map((a) => {
          const isTv = a.kind === 'tv' || a.kind === 'ona';
          if (isTv) tvIdx += 1;
          return {
            id: `shiki_${a.id}`,
            shikimoriId: String(a.id),
            title: a.russian || a.name,
            year: a.airedOn?.year || null,
            kind: mapShikimoriKind(a.kind),
            poster: proxyPosterUrl(a.poster?.mainUrl),
            seasonLabel: isTv ? `${tvIdx} сезон` : mapShikimoriKind(a.kind),
          };
        });
        seasonsCache[rawId] = { ts: Date.now(), seasons };
        res.json({ seasons });
        return;
      }
    }
  } catch {
    // ignore
  }

  res.json({ seasons: [] });
});

const ALLOWED_HLS_PROXY_HOSTS = new Set([
  'cache.libria.fun',
  'anilibria.top',
  'www.anilibria.top',
]);

function stripAniLibriaAdParams(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('countryIso');
    u.searchParams.delete('isAuthorized');
    u.searchParams.delete('isWithVideoAds');
    u.searchParams.delete('isWithVideoAdsAlways');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function toCleanHlsProxyUrl(rawUrl: string): string {
  const cleanUrl = stripAniLibriaAdParams(rawUrl);
  return `/api/player/hls-proxy?url=${encodeURIComponent(cleanUrl)}`;
}

// Ad-free HLS Manifest Proxy: Server-side VIP-gated (validates VIP session OR signed stream token)
app.get('/api/player/hls-proxy', async (req, res) => {
  const authUser = getAuthenticatedUserFromRequest(req);
  const streamToken = typeof req.query.st === 'string' ? req.query.st.trim() : '';
  const tokenAccountKey = streamToken ? verifyVipStreamToken(streamToken) : null;
  const hasActiveVipByToken = Boolean(tokenAccountKey && isAccountVipActive(tokenAccountKey));

  if (!authUser?.isPremium && !hasActiveVipByToken) {
    res.status(403).json({ error: 'VIP subscription required for VIP stream access' });
    return;
  }

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).end();
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(stripAniLibriaAdParams(rawUrl));
  } catch {
    res.status(400).end();
    return;
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHost = ALLOWED_HLS_PROXY_HOSTS.has(host) || host.endsWith('.libria.fun');
  if (parsed.protocol !== 'https:' || !allowedHost) {
    res.status(403).end();
    return;
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: { 'User-Agent': 'MB-UNIVERSE/3.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(upstream.status).end();
      return;
    }

    const body = await upstream.text();
    const lines = body.split(/\r?\n/);
    const cleanLines: string[] = [];
    let skippingAdBlock = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith('#EXT-X-DISCONTINUITY')) {
        // Inspect upcoming segment URL to see if this discontinuity block belongs to an external ad server
        let nextUri = '';
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
          const cand = lines[j].trim();
          if (cand && !cand.startsWith('#')) {
            nextUri = cand;
            break;
          }
        }
        if (nextUri && /^https?:\/\//i.test(nextUri) && !nextUri.includes('libria.fun')) {
          skippingAdBlock = true;
          continue;
        }
        if (skippingAdBlock) {
          skippingAdBlock = false;
          continue;
        }
      }

      if (skippingAdBlock) {
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('libria.fun')) {
          skippingAdBlock = false;
        } else {
          continue;
        }
      }

      if (trimmed && !trimmed.startsWith('#')) {
        try {
          const abs = new URL(trimmed, parsed).toString();
          cleanLines.push(abs);
          continue;
        } catch {
          // keep original line
        }
      }
      cleanLines.push(line);
    }

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(cleanLines.join('\n'));
  } catch {
    if (!res.headersSent) res.status(502).end();
  }
});

// Helper: Resolve official HLS streams from AniLibria v1 API strictly matching Shikimori ID (ad-stripped & proxied)
async function resolveAniLibriaCleanHls(
  shikimoriId?: string,
  title?: string,
  titleRomaji?: string
): Promise<any[] | null> {
  if (!shikimoriId || !/^\d+$/.test(shikimoriId)) return null;
  const cached = anilibriaHlsCache[shikimoriId];
  if (cached && Date.now() - cached.ts < 3600_000) {
    return cached.episodes;
  }

  const rawVariants = [
    titleRomaji,
    title,
    titleRomaji ? cleanRomajiForSearch(titleRomaji) : undefined,
    titleRomaji?.replace(/dandadan/gi, 'Dan Da Dan'),
    titleRomaji?.replace(/re:zero/gi, 'Re: Zero'),
    title?.split(':')[0],
    titleRomaji?.split(':')[0],
  ];

  const queries = Array.from(
    new Set(rawVariants.filter((q): q is string => Boolean(q && q.trim().length >= 3)))
  );

  for (const q of queries) {
    try {
      const sRes = await fetch(
        `https://anilibria.top/api/v1/app/search/releases?query=${encodeURIComponent(q.trim())}`,
        { signal: AbortSignal.timeout(3000) }
      );
      if (!sRes.ok) continue;
      const list = await sRes.json();
      if (!Array.isArray(list)) continue;

      const match = list.find((r: any) => String(r?.shikimori?.id || '') === shikimoriId);
      if (!match?.id) continue;

      const relRes = await fetch(`https://anilibria.top/api/v1/anime/releases/${match.id}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!relRes.ok) continue;
      const rel = await relRes.json();
      const rawEps = Array.isArray(rel?.episodes) ? rel.episodes : [];
      if (rawEps.length === 0) continue;

      const mapped = rawEps
        .sort((a: any, b: any) => (Number(a.ordinal) || 0) - (Number(b.ordinal) || 0))
        .map((ep: any, idx: number) => ({
          number: Number(ep.ordinal) || idx + 1,
          title: ep.name || `Серия ${Number(ep.ordinal) || idx + 1}`,
          duration: ep.duration ? `${Math.round(Number(ep.duration) / 60)} мин.` : '24 мин.',
          hls_1080: typeof ep.hls_1080 === 'string' ? toCleanHlsProxyUrl(ep.hls_1080) : undefined,
          hls_720: typeof ep.hls_720 === 'string' ? toCleanHlsProxyUrl(ep.hls_720) : undefined,
          hls_480: typeof ep.hls_480 === 'string' ? toCleanHlsProxyUrl(ep.hls_480) : undefined,
          opening:
            ep.opening?.start != null && ep.opening?.stop != null
              ? { start: Number(ep.opening.start), stop: Number(ep.opening.stop) }
              : undefined,
          ending:
            ep.ending?.start != null && ep.ending?.stop != null
              ? { start: Number(ep.ending.start), stop: Number(ep.ending.stop) }
              : undefined,
        }));

      anilibriaHlsCache[shikimoriId] = { ts: Date.now(), episodes: mapped };
      return mapped;
    } catch {
      // ignore and try next query
    }
  }

  anilibriaHlsCache[shikimoriId] = { ts: Date.now(), episodes: null };
  return null;
}

// Helper: Resolve ad-free direct HTTPS MP4 streams from AnimeVost API for titles missing on AniLibria
const animeVostCache: Record<string, { ts: number; episodes: any[] | null }> = {};

const ANIMEVOST_TITLE_HINTS: Record<string, string[]> = {
  '59193': ['Реинкарнация безработного', 'Mushoku Tensei'],
  '39535': ['Реинкарнация безработного', 'Mushoku Tensei'],
  '56784': ['Блич: Тысячелетняя кровавая война', 'Bleach: Sennen Kessen-hen'],
  '31240': ['Жизнь в альтернативном мире с нуля', 'Re: Zero kara Hajimeru'],
  '16498': ['Вторжение Гигантов', 'Attack on Titan'],
  '44511': ['Человек-бензопила', 'Chainsaw Man'],
  '37430': ['О моём перерождении в слизь', 'Tensei shitara Slime Datta Ken'],
  '57334': ['Дандадан', 'Dandadan'],
  '40748': ['Магическая битва', 'Jujutsu Kaisen'],
  '38000': ['Клинок, рассекающий демонов', 'Kimetsu no Yaiba'],
  '1535': ['Тетрадь Смерти', 'Death Note'],
};

async function resolveAnimeVostCleanMp4(
  shikimoriId?: string,
  title?: string,
  titleRomaji?: string
): Promise<any[] | null> {
  const cacheKey = `${shikimoriId || ''}_${title || ''}`.toLowerCase();
  const cached = animeVostCache[cacheKey];
  if (cached && Date.now() - cached.ts < 3600_000) {
    return cached.episodes;
  }

  const hints = shikimoriId ? ANIMEVOST_TITLE_HINTS[shikimoriId] || [] : [];
  const rawQueries = [
    ...hints,
    title,
    titleRomaji,
    title?.replace(/\b(Атака титанов)\b/gi, 'Вторжение Гигантов'),
    titleRomaji?.replace(/\b(Shingeki no Kyojin)\b/gi, 'Attack on Titan'),
    titleRomaji?.replace(/Re:Zero/gi, 'Re: Zero'),
    title?.split(':')[0],
    titleRomaji ? cleanRomajiForSearch(titleRomaji) : undefined,
  ];

  const queries = Array.from(
    new Set(
      rawQueries
        .map((s) => (s || '').trim())
        .filter((s) => s.length >= 4 && !/^re$/i.test(s))
    )
  );

  const expectedTokens = `${title || ''} ${titleRomaji || ''}`
    .toLowerCase()
    .split(/[^a-zа-яё0-9]+/i)
    .filter((w) => w.length >= 3 && !['сезон', 'season', 'the', 'and', 'для'].includes(w));

  const wantsOvaOrMovie = /(ova|ова|фильм|movie|special)/i.test(`${title || ''} ${titleRomaji || ''}`);

  for (const q of queries) {
    try {
      const sRes = await fetch('https://api.animevost.org/v1/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MB-UNIVERSE/3.0' },
        body: `name=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(3000),
      });
      if (!sRes.ok) continue;
      const sData = await sRes.json();
      const rows = Array.isArray(sData?.data) ? sData.data : [];
      if (rows.length === 0) continue;

      const scored = rows
        .map((item: any) => {
          const fullTitle = String(item?.title || '').toLowerCase();
          if (!wantsOvaOrMovie && /\b(ова|ova|фильм|movie)\b/i.test(fullTitle)) {
            return { item, score: -100 };
          }
          let score = 0;
          if (fullTitle.includes(q.toLowerCase())) score += 5;
          for (const tok of expectedTokens) {
            if (fullTitle.includes(tok)) score += 2;
          }
          if (fullTitle.includes('второй сезон') || fullTitle.includes('2nd season')) {
            score += /(2|ii|второй)/i.test(`${title || ''} ${titleRomaji || ''}`) ? 4 : -1;
          }
          if (fullTitle.includes('третий сезон') || fullTitle.includes('3rd season')) {
            score += /(3|iii|третий)/i.test(`${title || ''} ${titleRomaji || ''}`) ? 4 : -1;
          }
          return { item, score };
        })
        .filter((x: any) => x.score >= 3)
        .sort((a: any, b: any) => b.score - a.score);

      const best = scored[0]?.item;
      if (!best?.id) continue;

      const plRes = await fetch('https://api.animevost.org/v1/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MB-UNIVERSE/3.0' },
        body: `id=${encodeURIComponent(String(best.id))}`,
        signal: AbortSignal.timeout(3500),
      });
      if (!plRes.ok) continue;
      const playlist = await plRes.json();
      if (!Array.isArray(playlist) || playlist.length === 0) continue;

      const upgradeHttps = (u?: string) =>
        typeof u === 'string' && u.trim() ? u.trim().replace(/^http:\/\//i, 'https://') : undefined;

      const episodes = playlist
        .map((ep: any, idx: number) => {
          const numMatch = String(ep?.name || '').match(/(\d+)/);
          const epNum = numMatch ? Number(numMatch[1]) : idx + 1;
          return {
            number: epNum === 0 ? 0 : epNum || idx + 1,
            title: String(ep?.name || `Серия ${idx + 1}`),
            duration: '24 мин.',
            hls_720: upgradeHttps(ep?.hd),
            hls_480: upgradeHttps(ep?.std),
          };
        })
        .filter((ep: any) => ep.number >= 1 && (ep.hls_720 || ep.hls_480))
        .sort((a: any, b: any) => a.number - b.number);

      if (episodes.length === 0) continue;
      animeVostCache[cacheKey] = { ts: Date.now(), episodes };
      return episodes;
    } catch {
      // try next query
    }
  }

  animeVostCache[cacheKey] = { ts: Date.now(), episodes: null };
  return null;
}

// Video Player Resolver Endpoint: Server-Enforced Automatic API Switching (VIP API vs Kodik API)
app.get('/api/player/resolve', async (req, res) => {
  const { id, title, episode = '1', shikimoriId: qShikimori } = req.query;

  // NEVER trust any ?premium=... client parameter; derive VIP status strictly from signed session on server
  const authUser = getAuthenticatedUserFromRequest(req);
  const isPremium = Boolean(authUser?.isPremium);

  const anime = animeCatalog.find((a) => a.id === id || a.title === title || a.shikimoriId === qShikimori);
  const episodeNum = parseInt(episode as string, 10) || 1;
  const shikimoriId =
    (qShikimori as string) ||
    anime?.shikimoriId ||
    (typeof id === 'string' && id.startsWith('shiki_') ? id.replace('shiki_', '') : '');

  // Fetch live Shikimori details if not in static seed catalog so episode count & title are always accurate
  let liveMeta: any = null;
  if (!anime && shikimoriId && /^\d+$/.test(shikimoriId)) {
    if (shikimoriDetailsCache[shikimoriId]) {
      liveMeta = shikimoriDetailsCache[shikimoriId];
    } else {
      try {
        const gRes = await fetch('https://shikimori.io/api/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'MB-UNIVERSE/3.0' },
          body: JSON.stringify({
            query: `{ animes(ids: "${shikimoriId}") { id russian name episodes episodesAired } }`,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (gRes.ok) {
          const gd = await gRes.json();
          if (gd?.data?.animes?.[0]) {
            liveMeta = gd.data.animes[0];
            shikimoriDetailsCache[shikimoriId] = liveMeta;
          }
        }
      } catch {
        // ignore metadata lookup failure
      }
    }
  }

  const targetTitle = (anime?.title || liveMeta?.russian || liveMeta?.name || title || 'Аниме') as string;
  const targetRomaji = (anime?.titleRomaji || liveMeta?.name || '') as string;

  // NON-VIP / EXPIRED / GUEST: Automatically & exclusively connect Kodik API (all Kodik voiceovers; no VIP APIs)
  if (!isPremium) {
    const kodikData = await resolveKodik(shikimoriId, targetTitle);
    const kodikUrl =
      kodikData?.link ||
      (shikimoriId
        ? `https://kodikplayer.com/find-player?shikimoriID=${encodeURIComponent(shikimoriId)}`
        : `https://kodikplayer.com/find-player?title=${encodeURIComponent(targetTitle)}`);

    const totalEpisodes =
      anime?.episodesCount ||
      anime?.currentEpisodes ||
      Number(liveMeta?.episodes) ||
      Number(liveMeta?.episodesAired) ||
      12;

    const episodes = Array.from({ length: Math.min(totalEpisodes, 1500) }, (_, i) => ({
      number: i + 1,
      title: `Серия ${i + 1}`,
      duration: '24 мин.',
    }));

    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      animeId: anime?.id || id,
      shikimoriId,
      title: targetTitle,
      currentEpisode: episodeNum,
      totalEpisodes,
      isPremium: false,
      activeApi: 'kodik',
      kodikFound: Boolean(kodikData?.found),
      adFreeAvailable: false,
      adFreeProvider: null,
      sources: [
        {
          id: 'kodik',
          name: 'Kodik API (Все озвучки)',
          type: 'kodik',
          embedUrl: kodikUrl,
          quality: '720p HD',
          isDefault: true,
          description: 'Автоматически подключённый источник: Kodik API (доступны все озвучки)',
        },
      ],
      episodes,
    });
    return;
  }

  // VERIFIED VIP USER: Kodik is completely disabled; server automatically selects VIP ad-free API
  const anilibriaEpisodes = await resolveAniLibriaCleanHls(shikimoriId, targetTitle, targetRomaji);
  let directEpisodes = anilibriaEpisodes;
  let directProvider: 'anilibria' | 'animevost' | null =
    anilibriaEpisodes &&
    anilibriaEpisodes.some((ep) => Boolean(ep.hls_1080 || ep.hls_720 || ep.hls_480))
      ? 'anilibria'
      : null;

  if (!directProvider) {
    const vostEpisodes = await resolveAnimeVostCleanMp4(shikimoriId, targetTitle, targetRomaji);
    if (vostEpisodes && vostEpisodes.length > 0) {
      directEpisodes = vostEpisodes;
      directProvider = 'animevost';
    }
  }

  const hasAdFreeStream = Boolean(directProvider && directEpisodes && directEpisodes.length > 0);
  const has1080 = Boolean(directEpisodes?.some((e) => Boolean(e.hls_1080)));
  const streamToken = signVipStreamToken(String(authUser.accountKey));

  const appendVipToken = (u?: string) => {
    if (!u) return undefined;
    if (u.startsWith('/api/player/hls-proxy')) {
      return `${u}${u.includes('?') ? '&' : '?'}st=${encodeURIComponent(streamToken)}`;
    }
    return u;
  };

  const totalEpisodes =
    (hasAdFreeStream && directEpisodes ? directEpisodes.length : 0) ||
    anime?.episodesCount ||
    anime?.currentEpisodes ||
    Number(liveMeta?.episodes) ||
    Number(liveMeta?.episodesAired) ||
    12;

  const episodes =
    hasAdFreeStream && directEpisodes
      ? directEpisodes.map((ep) => ({
          ...ep,
          hls_1080: appendVipToken(ep.hls_1080),
          hls_720: appendVipToken(ep.hls_720),
          hls_480: appendVipToken(ep.hls_480),
        }))
      : Array.from({ length: Math.min(totalEpisodes, 1500) }, (_, i) => ({
          number: i + 1,
          title: `Серия ${i + 1}`,
          duration: '24 мин.',
        }));

  const providerLabel = directProvider === 'animevost' ? 'VIP API (AnimeVost)' : 'VIP API (AniLibria)';

  res.setHeader('Cache-Control', 'private, no-store');
  res.json({
    animeId: anime?.id || id,
    shikimoriId,
    title: targetTitle,
    currentEpisode: episodeNum,
    totalEpisodes,
    isPremium: true,
    activeApi: 'vip',
    kodikFound: false,
    adFreeAvailable: hasAdFreeStream,
    adFreeProvider: directProvider,
    sources: [
      {
        id: 'vip_hls',
        name: hasAdFreeStream
          ? `👑 ${providerLabel} • ${has1080 ? '1080p' : 'HD'} Без рекламы`
          : '👑 VIP API • Поиск потока',
        type: 'vip_hls',
        embedUrl: '',
        quality: has1080 ? '1080p Full HD' : '720p HD',
        isDefault: true,
        description: hasAdFreeStream
          ? `Автоматический VIP-источник (${directProvider === 'animevost' ? 'AnimeVost MP4' : 'AniLibria HLS'}) • Без рекламы`
          : 'VIP-источник активен (Kodik отключён для VIP-аккаунтов)',
      },
    ],
    episodes,
  });
});

// External Search across 15,000+ anime via Shikimori GraphQL + AniList fallback
app.get('/api/anime/external-search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.json({ animes: [] });
    return;
  }

  try {
    const shikiResults = await queryShikimoriGraphQL({ search: q, limit: 15, order: 'popularity' });
    if (shikiResults.length > 0) {
      res.json({ animes: shikiResults });
      return;
    }
  } catch (e) {
    console.warn('Shikimori search fallback to AniList:', e);
  }

  try {
    const aniResults = await queryAniListGraphQL({ search: q, perPage: 12 });
    res.json({ animes: aniResults });
  } catch {
    res.json({ animes: [] });
  }
});

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getAnimeUniqueKey(a: any): string {
  return String(a?.shikimoriId || a?.id || a?.title || '');
}

function isGoodHomeCard(a: any): boolean {
  if (!a || !a.title || a.title === 'Аниме') return false;
  if (!a.poster || a.poster === '/api/img') return false;
  if (/(рекап|recap|\bcm\b|\bpv\b)/i.test(a.title)) return false;
  if (typeof a.rating === 'number' && a.rating < 6.0) return false;
  return true;
}

// Home Feed endpoint: 5 featured hero items + 3 distinct randomized non-overlapping rows
app.get('/api/anime/home-feed', async (_req, res) => {
  const ongoingPage = 1 + Math.floor(Math.random() * 3);
  const randomPopPage = 1 + Math.floor(Math.random() * 32);
  const randomRankPage = 1 + Math.floor(Math.random() * 28);

  const [ongoingRes, popRes, rankRes] = await Promise.allSettled([
    queryShikimoriGraphQL({ page: ongoingPage, limit: 25, status: 'ongoing', kind: 'tv', order: 'popularity' }),
    queryShikimoriGraphQL({ page: randomPopPage, limit: 32, kind: 'tv', order: 'popularity' }),
    queryShikimoriGraphQL({ page: randomRankPage, limit: 32, kind: 'tv', order: 'ranked' }),
  ]);

  let ongoingPool: any[] = ongoingRes.status === 'fulfilled' ? ongoingRes.value : [];
  let popPool: any[] = popRes.status === 'fulfilled' ? popRes.value : [];
  let rankPool: any[] = rankRes.status === 'fulfilled' ? rankRes.value : [];

  // AniList fallback if Shikimori calls failed
  if (ongoingPool.length === 0 && popPool.length === 0 && rankPool.length === 0) {
    try {
      const [aniPop, aniTop] = await Promise.all([
        queryAniListGraphQL({ page: 1 + Math.floor(Math.random() * 15), perPage: 25, sort: 'POPULARITY_DESC' }),
        queryAniListGraphQL({ page: 1 + Math.floor(Math.random() * 15), perPage: 25, sort: 'SCORE_DESC' }),
      ]);
      popPool = aniPop;
      rankPool = aniTop;
    } catch {
      // keep local catalog fallback
    }
  }

  const usedKeys = new Set<string>();
  const takeUnique = (candidates: any[], count: number): any[] => {
    const picked: any[] = [];
    for (const item of candidates) {
      const key = getAnimeUniqueKey(item);
      if (!key || usedKeys.has(key)) continue;
      usedKeys.add(key);
      picked.push(item);
      if (picked.length >= count) break;
    }
    return picked;
  };

  // Pick 5 featured slides from curated high-res catalog (with Mushoku/Dandadan/etc. rotated randomly)
  const featured = takeUnique(shuffleArray(animeCatalog), 5);

  const localOngoing = shuffleArray(animeCatalog.filter((a) => a.isOngoing || a.status === 'Онгоинг'));
  const localRest = shuffleArray(animeCatalog);

  const goodOngoing = shuffleArray(ongoingPool.filter(isGoodHomeCard));
  const goodPop = shuffleArray(popPool.filter(isGoodHomeCard));
  const goodRank = shuffleArray(rankPool.filter(isGoodHomeCard));

  const row1 = takeUnique([...goodOngoing, ...localOngoing, ...goodPop], 14);
  const row2 = takeUnique([...goodPop, ...goodRank, ...localRest], 14);
  const row3 = takeUnique([...goodRank, ...localRest, ...goodPop, ...goodOngoing], 14);

  res.json({
    featured,
    row1,
    row2,
    row3,
  });
});

// Hero Epic GIF-Video Moment Resolver (Widescreen, full-FPS MP4 GIF-videos via Tenor + proxy, with GIF fallback)
const heroGifCache = new Map<
  string,
  { ts: number; items: { mediaUrl: string; mediaType: 'video' | 'gif'; durationMs: number; source: string }[] }
>();

const HERO_GIF_QUERIES: Record<string, { queries: string[]; keywords: string[] }> = {
  '59193': {
    queries: ['mushoku-tensei-fight', 'mushoku-tensei-orsted-rudeus'],
    keywords: ['mushoku', 'rudeus', 'eris', 'orsted', 'paul', 'sylphy', 'roxy'],
  },
  '61469': {
    queries: ['jojo-bizarre-adventure-fight', 'jotaro-dio-jojo'],
    keywords: ['jojo', 'jotaro', 'dio', 'giorno', 'star-platinum', 'stand', 'steel-ball', 'johnny', 'gyro'],
  },
  '56784': {
    queries: ['bleach-tybw-fight', 'bleach-bankai-fight'],
    keywords: ['bleach', 'ichigo', 'bankai', 'kenpachi', 'aizen', 'mayuri', 'byakuya', 'yamamoto', 'rukia'],
  },
  '62542': {
    queries: ['grand-blue-anime', 'grand-blue-diving-anime'],
    keywords: ['grand', 'blue', 'iori', 'kohei', 'chisa'],
  },
  '1735': {
    queries: ['naruto-shippuden-fight', 'naruto-sasuke-fight'],
    keywords: ['naruto', 'sasuke', 'madara', 'itachi', 'kakashi', 'pain', 'minato', 'obito'],
  },
  '52991': {
    queries: ['sousou-no-frieren-fight', 'frieren-magic-anime'],
    keywords: ['frieren', 'fern', 'stark', 'zoltraak', 'himmel', 'serie'],
  },
  '31240': {
    queries: ['rezero-anime-fight', 're-zero-subaru-emilia'],
    keywords: ['rezero', 're-zero', 'subaru', 'rem', 'emilia', 'garfiel', 'reinhard', 'julius'],
  },
  '21': {
    queries: ['one-piece-gear-5-fight', 'one-piece-luffy-zoro-fight'],
    keywords: ['one-piece', 'luffy', 'zoro', 'kaido', 'gear-5', 'shanks', 'sanji'],
  },
  '62076': {
    queries: ['super-no-ura-de-yani-suu-futari', 'smoking-behind-the-supermarket'],
    keywords: ['super', 'smoking', 'sasaki', 'yamada', 'tayama'],
  },
  '1535': {
    queries: ['death-note-light-yagami-epic', 'death-note-l-ryuk-anime'],
    keywords: ['death-note', 'light-yagami', 'yagami', 'ryuk', 'kira', 'lawliet'],
  },
  '16498': {
    queries: ['attack-on-titan-levi-fight', 'attack-on-titan-eren-fight'],
    keywords: ['attack-on-titan', 'aot', 'shingeki', 'levi', 'eren', 'mikasa', 'titan'],
  },
  '40748': {
    queries: ['jujutsu-kaisen-fight', 'jujutsu-kaisen-domain-expansion'],
    keywords: ['jujutsu', 'gojo', 'sukuna', 'yuji', 'itadori', 'megumi', 'yuta', 'domain'],
  },
  '57334': {
    queries: ['dandadan-fight', 'dandadan-okarun-anime'],
    keywords: ['dandadan', 'okarun', 'momo', 'ayase', 'seiko', 'turbo'],
  },
  '52299': {
    queries: ['solo-leveling-fight', 'solo-leveling-arise-fight'],
    keywords: ['solo-leveling', 'jinwoo', 'jin-woo', 'jingwoo', 'igris', 'beru', 'arise'],
  },
  '37430': {
    queries: ['tensura-rimuru-fight', 'that-time-i-got-reincarnated-as-a-slime-fight'],
    keywords: ['rimuru', 'tensura', 'slime', 'tempest', 'diablo', 'veldora'],
  },
  '44511': {
    queries: ['chainsaw-man-denji-fight', 'chainsaw-man-anime'],
    keywords: ['chainsaw', 'denji', 'makima', 'aki', 'power', 'pochita'],
  },
  '38000': {
    queries: ['demon-slayer-tanjiro-fight', 'kimetsu-no-yaiba-fight'],
    keywords: ['demon-slayer', 'tanjiro', 'zenitsu', 'rengoku', 'tengen', 'kimetsu', 'akaza', 'nezuko'],
  },
};

function cleanRomajiForSearch(raw: string): string {
  return raw
    .replace(/\b(\d+(st|nd|rd|th)?\s*season|season\s*\d+|part\s*\d+|cour\s*\d+|iii|ii|iv|v)\b/gi, '')
    .replace(/\s+\d+$/g, '')
    .replace(/[:\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALLOWED_HERO_MEDIA_HOSTS = new Set([
  'media.tenor.com',
  'media1.tenor.com',
  'c.tenor.com',
]);

function toHeroProxyUrl(rawUrl: string): string {
  return `/api/media-proxy?url=${encodeURIComponent(rawUrl)}`;
}

app.get('/api/media-proxy', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).end();
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.status(400).end();
    return;
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_HERO_MEDIA_HOSTS.has(parsed.hostname)) {
    res.status(403).end();
    return;
  }

  try {
    const reqHeaders: Record<string, string> = {
      'User-Agent': 'MB-UNIVERSE/3.0',
    };
    if (typeof req.headers.range === 'string' && req.headers.range.startsWith('bytes=')) {
      reqHeaders.Range = req.headers.range;
    }

    const upstream = await fetch(parsed.toString(), {
      headers: reqHeaders,
      signal: AbortSignal.timeout(12000),
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).end();
      return;
    }

    res.status(upstream.status);
    const forwardHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control'];
    for (const h of forwardHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    if (!upstream.headers.get('cache-control')) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }

    if (upstream.body) {
      Readable.fromWeb(upstream.body as any).pipe(res);
    } else {
      res.end();
    }
  } catch {
    if (!res.headersSent) res.status(502).end();
  }
});

interface TenorGifCandidate {
  url: string;
  mediaType: 'video' | 'gif';
  duration: number;
  width: number;
  height: number;
  size: number;
  text: string;
  score: number;
}

const TENOR_JUNK_REGEX =
  /(meme|diddy|troll|roblox|minecraft|fortnite|caption|subtitles|funny|chibi|crying|blush|hug|kiss|ship|sigma|phonk|tiktok|amv|capcut|reaction|tobias|cosplay|parody|live-action|gif-maker)/;
const TENOR_EPIC_REGEX =
  /(fight|vs|battle|domain|bankai|gear|magic|slash|clash|power|aura|explosion|ultimate|awakening|arise|transform|sword|final|epic|scene|sakuga|action|orsted|sukuna|gojo|levi|akaza|madara|ichigo|jotaro|dio|jinwoo|jingwoo|okarun|frieren|rimuru|tanjiro|denji|luffy)/;

async function fetchTenorStoreResults(slug: string): Promise<any[]> {
  try {
    const res = await fetch(`https://tenor.com/search/${encodeURIComponent(slug)}-gifs`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const m = html.match(/<script[^>]*id="store-cache"[^>]*>([\s\S]*?)<\/script>/);
    if (m?.[1]) {
      const store = JSON.parse(m[1]);
      const searchObj = store?.universal?.search || {};
      const all: any[] = [];
      for (const k of Object.keys(searchObj)) {
        if (Array.isArray(searchObj[k]?.results)) {
          all.push(...searchObj[k].results);
        }
      }
      if (all.length > 0) return all;
    }

    // Regex fallback if Tenor script structure changes
    const clean = html.replace(/\\u002F/g, '/');
    const mp4Matches = [
      ...clean.matchAll(
        /"mp4":\{"url":"(https:\/\/media1?\.tenor\.com\/[^"]+\.mp4)","duration":([0-9.]+),"preview":"[^"]*","dims":\[(\d+),(\d+)\],"size":(\d+)\}/g
      ),
    ];
    return mp4Matches.map((gm) => ({
      content_description: '',
      url: gm[1],
      media_formats: {
        mp4: {
          url: gm[1],
          duration: Number(gm[2]),
          dims: [Number(gm[3]), Number(gm[4])],
          size: Number(gm[5]),
        },
      },
    }));
  } catch {
    return [];
  }
}

app.get('/api/anime/hero-gif', async (req, res) => {
  const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  const romaji = typeof req.query.romaji === 'string' ? req.query.romaji.trim() : '';
  const shikimoriId = typeof req.query.shikimoriId === 'string' ? req.query.shikimoriId.trim() : '';
  const index = Math.max(0, parseInt(String(req.query.index || '0'), 10) || 0);

  const cacheKey = `gif_video_v3_${shikimoriId}_${romaji || title}`.toLowerCase();
  const cached = heroGifCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 3600_000) {
    const picked = cached.items.length > 0 ? cached.items[index % cached.items.length] : null;
    res.json({
      mediaUrl: picked?.mediaUrl || null,
      mediaType: picked?.mediaType || null,
      durationMs: picked?.durationMs || null,
      source: picked?.source || null,
      total: cached.items.length,
      items: cached.items,
    });
    return;
  }

  const override = HERO_GIF_QUERIES[shikimoriId];
  const baseRomaji = cleanRomajiForSearch(romaji || title);
  const stopWords = new Set(['the', 'and', 'for', 'anime', 'no', 'wa', 'ga', 'ni', 'wo', 'to', 'de', 'kara', 'hen', 'movie']);
  const words = baseRomaji
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  const significantWords = words.filter((w) => w.length >= 3 && !stopWords.has(w));

  const autoSlug = words.slice(0, 4).join('-');
  const shortSlug = words.slice(0, 2).join('-');
  const searchSlugs = Array.from(
    new Set(
      [
        ...(override?.queries || []),
        autoSlug ? `${autoSlug}-fight` : '',
        autoSlug ? `${autoSlug}-anime` : '',
        shortSlug && shortSlug !== autoSlug ? `${shortSlug}-anime-fight` : '',
      ].filter((s) => s.length >= 4)
    )
  );

  const keywords = override?.keywords || significantWords;
  const candidateMap = new Map<string, TenorGifCandidate>();

  for (const slug of searchSlugs) {
    const rawResults = await fetchTenorStoreResults(slug);
    for (const r of rawResults) {
      // Prefer Tenor MP4 (10x smaller, instant 206 streaming, full 24-60 FPS) with GIF fallback
      const mp4Fmt = r?.media_formats?.mp4;
      const gifFmt = r?.media_formats?.gif;
      const fmt = mp4Fmt?.url ? mp4Fmt : gifFmt;
      const mediaType: 'video' | 'gif' = mp4Fmt?.url ? 'video' : 'gif';

      if (!fmt?.url || typeof fmt.url !== 'string' || !Array.isArray(fmt.dims) || fmt.dims.length < 2) continue;
      if (!/^https:\/\/media1?\.tenor\.com\/.+\.(mp4|gif)$/i.test(fmt.url)) continue;

      const width = Number(fmt.dims[0]) || 0;
      const height = Number(fmt.dims[1]) || 0;
      const ratio = width / Math.max(1, height);
      const duration = Number(fmt.duration) || 0;
      const size = Number(fmt.size) || 0;
      const text = `${r.content_description || ''} ${r.url || ''} ${fmt.url}`.toLowerCase();

      // Enforce clean widescreen anime moments (no square/vertical memes, no tiny stickers)
      if (width < 360 || ratio < 1.42 || ratio > 2.65) continue;
      if (duration < 2.0) continue;
      if (mediaType === 'video' && size > 6_000_000) continue;
      if (mediaType === 'gif' && size > 6_000_000) continue;
      if (TENOR_JUNK_REGEX.test(text)) continue;

      const matchesTitle = keywords.length === 0 || keywords.some((kw) => text.includes(kw));
      if (!matchesTitle) continue;

      let score = mediaType === 'video' ? 5 : 0;
      if (TENOR_EPIC_REGEX.test(text)) score += 4;
      if (width >= 480) score += 3;
      if (duration >= 3.2 && duration <= 9.5) score += 2;

      const prev = candidateMap.get(fmt.url);
      if (!prev || score > prev.score) {
        candidateMap.set(fmt.url, { url: fmt.url, mediaType, duration, width, height, size, text, score });
      }
    }

    if (candidateMap.size >= 8) break;
  }

  const ranked = Array.from(candidateMap.values())
    .sort((a, b) => b.score - a.score || b.width - a.width || b.duration - a.duration)
    .slice(0, 8);

  const items = ranked.map((c) => ({
    mediaUrl: toHeroProxyUrl(c.url),
    mediaType: c.mediaType,
    durationMs: Math.min(10000, Math.max(3500, Math.round(c.duration * 1000))),
    source: 'tenor',
  }));

  heroGifCache.set(cacheKey, { ts: Date.now(), items });
  const picked = items.length > 0 ? items[index % items.length] : null;
  res.json({
    mediaUrl: picked?.mediaUrl || null,
    mediaType: picked?.mediaType || null,
    durationMs: picked?.durationMs || null,
    source: picked?.source || null,
    total: items.length,
    items,
  });
});

// Hero Official Trailer Resolver (AniList -> Shikimori -> Jikan, verified embeddable via YouTube oEmbed)
const heroTrailerCache = new Map<
  string,
  { ts: number; mediaType: 'youtube' | null; youtubeId?: string }
>();

function extractYouTubeId(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

async function isYouTubeEmbeddable(ytId: string): Promise<boolean> {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
      { signal: AbortSignal.timeout(2500) }
    );
    return r.ok;
  } catch {
    return false;
  }
}

app.get('/api/anime/hero-trailer', async (req, res) => {
  const shikimoriId = typeof req.query.shikimoriId === 'string' ? req.query.shikimoriId.trim() : '';
  const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  const romaji = typeof req.query.romaji === 'string' ? req.query.romaji.trim() : '';

  const cacheKey = `${shikimoriId}_${romaji || title}`.toLowerCase();
  const cached = heroTrailerCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 3600_000) {
    res.json({
      mediaType: cached.mediaType,
      youtubeId: cached.youtubeId || null,
    });
    return;
  }

  let youtubeId: string | null = null;

  // 1. Try AniList GraphQL trailer (by MAL/Shikimori ID)
  if (/^\d+$/.test(shikimoriId)) {
    try {
      const aRes = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'query ($idMal: Int) { Media(idMal: $idMal, type: ANIME) { trailer { id site } } }',
          variables: { idMal: Number(shikimoriId) },
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (aRes.ok) {
        const aJson = await aRes.json();
        const tr = aJson?.data?.Media?.trailer;
        if (tr?.site === 'youtube') {
          const cand = extractYouTubeId(tr.id);
          if (cand && (await isYouTubeEmbeddable(cand))) {
            youtubeId = cand;
          }
        }
      }
    } catch {
      // try next source
    }
  }

  // 2. Try Shikimori /videos API
  if (!youtubeId && /^\d+$/.test(shikimoriId)) {
    try {
      const sRes = await fetch(`https://shikimori.io/api/animes/${shikimoriId}/videos`, {
        headers: { 'User-Agent': 'MB-UNIVERSE/3.0' },
        signal: AbortSignal.timeout(3000),
      });
      if (sRes.ok) {
        const vids = await sRes.json();
        if (Array.isArray(vids)) {
          const sorted = [...vids].sort((a: any, b: any) => (a.kind === 'pv' ? -1 : b.kind === 'pv' ? 1 : 0));
          for (const v of sorted) {
            const cand = extractYouTubeId(v.player_url || v.url);
            if (cand && (await isYouTubeEmbeddable(cand))) {
              youtubeId = cand;
              break;
            }
          }
        }
      }
    } catch {
      // try next source
    }
  }

  // 3. Try Jikan (MAL) /videos API
  if (!youtubeId && /^\d+$/.test(shikimoriId)) {
    try {
      const jRes = await fetch(`https://api.jikan.moe/v4/anime/${shikimoriId}/videos`, {
        signal: AbortSignal.timeout(3000),
      });
      if (jRes.ok) {
        const jJson = await jRes.json();
        const promos = Array.isArray(jJson?.data?.promo) ? jJson.data.promo : [];
        for (const p of promos) {
          const cand = extractYouTubeId(p?.trailer?.youtube_id || p?.trailer?.embed_url || p?.trailer?.url);
          if (cand && (await isYouTubeEmbeddable(cand))) {
            youtubeId = cand;
            break;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  heroTrailerCache.set(cacheKey, {
    ts: Date.now(),
    mediaType: youtubeId ? 'youtube' : null,
    youtubeId: youtubeId || undefined,
  });

  res.json({
    mediaType: youtubeId ? 'youtube' : null,
    youtubeId: youtubeId || null,
  });
});

// Full 15,000+ Anime Catalog endpoint with live pagination, search, category & filters
app.get('/api/anime/catalog', async (req, res) => {
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const limit = Math.min(50, Math.max(10, parseInt(String(req.query.limit || '30'), 10) || 30));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'Все';
  const genre = typeof req.query.genre === 'string' ? req.query.genre : 'Все';
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'popularity';
  const category = typeof req.query.category === 'string' ? req.query.category : 'all';

  const cacheKey = `${page}_${limit}_${search}_${status}_${genre}_${sortBy}_${category}`;
  const cached = catalogCache[cacheKey];
  if (cached && Date.now() - cached.ts < 300_000) {
    res.json(cached.data);
    return;
  }

  let shikiStatus: string | undefined;
  if (status === 'Онгоинг' || category === 'ongoing') shikiStatus = 'ongoing';
  else if (status === 'Вышел') shikiStatus = 'released';
  else if (status === 'Анонс') shikiStatus = 'anons';

  let shikiOrder = 'popularity';
  if (sortBy === 'rating' || category === 'season') shikiOrder = 'ranked';
  else if (sortBy === 'year') shikiOrder = 'aired_on';

  const shikiGenre = genre !== 'Все' ? GENRE_NAME_TO_SHIKIMORI_ID[genre] : undefined;

  let remoteAnimes: any[] = [];
  try {
    remoteAnimes = await queryShikimoriGraphQL({
      page,
      limit,
      search: search || undefined,
      status: shikiStatus,
      genre: shikiGenre,
      order: shikiOrder,
    });
  } catch (e) {
    console.warn('Shikimori GraphQL catalog fallback:', e);
    try {
      remoteAnimes = await queryAniListGraphQL({
        page,
        perPage: limit,
        search: search || undefined,
        sort: sortBy === 'rating' ? 'SCORE_DESC' : sortBy === 'year' ? 'START_DATE_DESC' : 'POPULARITY_DESC',
      });
    } catch {
      remoteAnimes = [];
    }
  }

  let combined = remoteAnimes;

  // On page 1 with no search/genre/status filters, merge curated featured picks first (deduplicated)
  if (page === 1 && !search && genre === 'Все' && status === 'Все' && category === 'all') {
    const seenShiki = new Set(animeCatalog.map((a) => String(a.shikimoriId)));
    const extra = remoteAnimes.filter((a) => !seenShiki.has(String(a.shikimoriId)));
    combined = [...animeCatalog, ...extra];
  } else if (remoteAnimes.length === 0) {
    // Offline/rate-limit safety fallback to local curated catalog filtered locally
    let local = [...animeCatalog];
    if (search) {
      const q = search.toLowerCase();
      local = local.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.titleRomaji.toLowerCase().includes(q) ||
          a.genres.some((g: string) => g.toLowerCase().includes(q))
      );
    }
    if (status !== 'Все') local = local.filter((a) => a.status === status);
    if (genre !== 'Все') local = local.filter((a) => a.genres.includes(genre));
    combined = local;
  }

  const payload = {
    total: 15000,
    page,
    limit,
    hasMore: remoteAnimes.length >= Math.min(limit, 15),
    animes: combined,
  };

  catalogCache[cacheKey] = { ts: Date.now(), data: payload };
  res.json(payload);
});

// Single anime endpoint
app.get('/api/anime/:id', (req, res) => {
  const anime = animeCatalog.find((a) => a.id === req.params.id || a.shikimoriId === req.params.id);
  if (!anime) {
    res.status(404).json({ error: 'Anime not found' });
    return;
  }
  res.json(anime);
});

// Airing schedule endpoint
app.get('/api/anime-schedule', async (_req, res) => {
  const fallbackSchedule = [
    {
      id: 's1',
      dayOfWeek: 1,
      dayName: 'Понедельник',
      time: '19:30',
      title: 'Блич: Тысячелетняя кровавая война — Конфликт',
      episodeNumber: 14,
      animeId: 'bleach-sennen',
      poster: animeCatalog.find((a) => a.id === 'bleach-sennen')?.poster || animeCatalog[0].poster,
      status: 'Вышел',
    },
    {
      id: 's2',
      dayOfWeek: 2,
      dayName: 'Вторник',
      time: '18:00',
      title: 'О моём перерождении в слизь',
      episodeNumber: 24,
      animeId: 'slime',
      poster: animeCatalog.find((a) => a.id === 'slime')?.poster || animeCatalog[1].poster,
      status: 'В базе',
    },
    {
      id: 's3',
      dayOfWeek: 3,
      dayName: 'Среда',
      time: '20:00',
      title: 'Дандадан',
      episodeNumber: 12,
      animeId: 'dandadan',
      poster: animeCatalog.find((a) => a.id === 'dandadan')?.poster || animeCatalog[2].poster,
      status: 'В базе',
    },
    {
      id: 's4',
      dayOfWeek: 5,
      dayName: 'Пятница',
      time: '21:30',
      title: 'Магическая битва',
      episodeNumber: 24,
      animeId: 'jujutsu',
      poster: animeCatalog.find((a) => a.id === 'jujutsu')?.poster || animeCatalog[3].poster,
      status: 'В базе',
    },
    {
      id: 's5',
      dayOfWeek: 7,
      dayName: 'Воскресенье',
      time: '09:30',
      title: 'Ван-Пис',
      episodeNumber: 1123,
      animeId: 'onepiece',
      poster: animeCatalog.find((a) => a.id === 'onepiece')?.poster || animeCatalog[4].poster,
      status: 'Онгоинг',
    },
  ];

  res.json({ schedule: fallbackSchedule });
});

// ============================================================================
// Google & Apple OAuth Authentication (Popup Flow + Verified Session)
// ============================================================================
const oauthStateStore = new Map<string, { provider: 'google' | 'apple'; createdAt: number }>();
const oauthExchangeStore = new Map<string, { user: any; token: string; createdAt: number }>();
let appleJwksCache: { ts: number; keys: any[] } | null = null;

function getAppBaseUrl(req: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through to host header
    }
  }
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].split(',')[0].trim() : '';
  const host = forwardedHost || req.headers.host || `localhost:${PORT}`;
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const proto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : isLocal
      ? 'http'
      : 'https';
  return `${proto}://${host}`;
}

function cleanupAuthStores() {
  const now = Date.now();
  for (const [k, v] of oauthStateStore.entries()) {
    if (now - v.createdAt > 10 * 60_000) oauthStateStore.delete(k);
  }
  for (const [k, v] of oauthExchangeStore.entries()) {
    if (now - v.createdAt > 90_000) oauthExchangeStore.delete(k);
  }
}

function verifySameOriginMutation(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'MB-UNIVERSE') return true;
  const origin = req.headers.origin;
  const host = (typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'].split(',')[0].trim() : '') || req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function renderPopupResultHtml(payload: { type: 'OAUTH_AUTH_SUCCESS' | 'OAUTH_AUTH_ERROR'; provider: 'google' | 'apple'; exchangeCode?: string; errorCode?: string }) {
  const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
  const titleText = payload.type === 'OAUTH_AUTH_SUCCESS' ? 'Вход выполнен! Закрытие окна...' : 'Не удалось завершить вход';
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>MB UNIVERSE — Авторизация</title>
  <style>
    body { margin:0; font-family: system-ui, sans-serif; background:#0b0c12; color:#fff; display:flex; align-items:center; justify-content:center; min-height:100vh; text-align:center; padding:24px; }
    .box { max-width:340px; padding:24px; border-radius:20px; background:#141625; border:1px solid rgba(255,255,255,0.1); }
    p { font-size:14px; color:#cbd5e1; margin:8px 0 0; }
  </style>
</head>
<body>
  <div class="box">
    <h3>${titleText}</h3>
    <p>Окно закроется автоматически.</p>
  </div>
  <script>
    (function() {
      var data = ${serialized};
      if (window.opener) {
        window.opener.postMessage(data, '*');
        setTimeout(function() { window.close(); }, 150);
      } else {
        window.location.href = '/';
      }
    })();
  </script>
</body>
</html>`;
}

async function verifyAppleIdToken(idToken: string, expectedAudience: string): Promise<{ sub: string; email?: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Invalid Apple ID token format');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

  if (!appleJwksCache || Date.now() - appleJwksCache.ts > 3600_000) {
    const jwksRes = await fetch('https://appleid.apple.com/auth/keys', {
      signal: AbortSignal.timeout(4000),
    });
    if (!jwksRes.ok) throw new Error('Failed to fetch Apple public keys');
    const jwksJson = await jwksRes.json();
    appleJwksCache = { ts: Date.now(), keys: Array.isArray(jwksJson?.keys) ? jwksJson.keys : [] };
  }

  const jwk = appleJwksCache.keys.find((k: any) => k.kid === header.kid && k.alg === header.alg);
  if (!jwk) throw new Error('Apple signing key not found');

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    Buffer.from(sigB64, 'base64url')
  );
  if (!verified) throw new Error('Invalid Apple ID token signature');

  if (payload.iss !== 'https://appleid.apple.com') throw new Error('Invalid Apple token issuer');
  if (payload.aud !== expectedAudience) throw new Error('Invalid Apple token audience');
  if (!payload.exp || Number(payload.exp) < Math.floor(Date.now() / 1000)) throw new Error('Apple token expired');

  return { sub: String(payload.sub || ''), email: typeof payload.email === 'string' ? payload.email : undefined };
}

// Account keys and VIP enrichment are handled via top-level persistent store helpers.

app.get('/api/auth/providers', (req, res) => {
  const baseUrl = getAppBaseUrl(req);
  res.json({
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    apple: Boolean(process.env.APPLE_CLIENT_ID),
    googleCallbackUrl: `${baseUrl}/auth/google/callback`,
    appleCallbackUrl: `${baseUrl}/auth/apple/callback`,
  });
});

app.post('/api/auth/email', (req, res) => {
  if (!verifySameOriginMutation(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    res.status(400).json({ error: 'Введите корректный Email.' });
    return;
  }

  const displayName = (rawName || rawEmail.split('@')[0] || 'Отаку').slice(0, 40);
  const accountKey = buildAccountKey('email', rawEmail);
  const user = enrichUserWithVip({
    name: displayName,
    email: rawEmail,
    avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(rawEmail)}`,
    provider: 'email',
    accountKey,
    level: 1,
  });

  const sessionToken = signSessionToken(user);
  setSessionCookie(res, sessionToken);
  res.json({ user, token: sessionToken });
});

app.get('/api/auth/google/url', (req, res) => {
  cleanupAuthStores();
  const baseUrl = getAppBaseUrl(req);
  const redirectUri = `${baseUrl}/auth/google/callback`;
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    res.json({
      configured: false,
      url: null,
      error: 'Google OAuth не настроен. Добавьте GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET в Settings → Secrets.',
      missingVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      callbackUrl: redirectUri,
    });
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  oauthStateStore.set(state, { provider: 'google', createdAt: Date.now() });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.json({ configured: true, url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

app.get(['/auth/google/callback', '/auth/google/callback/'], async (req, res) => {
  cleanupAuthStores();
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';

  const savedState = state ? oauthStateStore.get(state) : undefined;
  if (state) oauthStateStore.delete(state);

  if (!code || !savedState || savedState.provider !== 'google') {
    res.status(400).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'google', errorCode: 'invalid_state' }));
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const redirectUri = `${getAppBaseUrl(req)}/auth/google/callback`;

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!tokenRes.ok) {
      res.status(400).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'google', errorCode: 'token_exchange_failed' }));
      return;
    }

    const tokenJson = await tokenRes.json();
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(5000),
    });

    if (!profileRes.ok) {
      res.status(400).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'google', errorCode: 'profile_fetch_failed' }));
      return;
    }

    const profile = await profileRes.json();
    const email = String(profile.email || '');
    const displayName = String(profile.name || profile.given_name || (email ? email.split('@')[0] : 'Google User'));
    const accountKey = buildAccountKey('google', email, profile.id ? String(profile.id) : undefined);
    const user = enrichUserWithVip({
      name: displayName,
      email,
      avatar:
        typeof profile.picture === 'string' && profile.picture.startsWith('https://')
          ? profile.picture
          : `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(displayName)}`,
      provider: 'google',
      accountKey,
      level: 1,
    });

    const sessionToken = signSessionToken(user);
    setSessionCookie(res, sessionToken);
    const exchangeCode = crypto.randomBytes(24).toString('hex');
    oauthExchangeStore.set(exchangeCode, { user, token: sessionToken, createdAt: Date.now() });

    res.send(renderPopupResultHtml({ type: 'OAUTH_AUTH_SUCCESS', provider: 'google', exchangeCode }));
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res.status(500).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'google', errorCode: 'server_error' }));
  }
});

app.get('/api/auth/apple/url', (req, res) => {
  cleanupAuthStores();
  const baseUrl = getAppBaseUrl(req);
  const redirectUri = `${baseUrl}/auth/apple/callback`;
  const clientId = process.env.APPLE_CLIENT_ID?.trim();

  if (!clientId) {
    res.json({
      configured: false,
      url: null,
      error: 'Apple Sign In не настроен. Добавьте APPLE_CLIENT_ID (Services ID) в Settings → Secrets.',
      missingVars: ['APPLE_CLIENT_ID'],
      callbackUrl: redirectUri,
    });
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  oauthStateStore.set(state, { provider: 'apple', createdAt: Date.now() });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code id_token',
    response_mode: 'form_post',
    scope: 'name email',
    state,
  });

  res.json({ configured: true, url: `https://appleid.apple.com/auth/authorize?${params.toString()}` });
});

const handleAppleCallback = async (req: express.Request, res: express.Response) => {
  cleanupAuthStores();
  const payloadSource = req.method === 'POST' ? req.body || {} : req.query || {};
  const idToken = typeof payloadSource.id_token === 'string' ? payloadSource.id_token : '';
  const state = typeof payloadSource.state === 'string' ? payloadSource.state : '';

  const savedState = state ? oauthStateStore.get(state) : undefined;
  if (state) oauthStateStore.delete(state);

  const clientId = process.env.APPLE_CLIENT_ID?.trim() || '';
  if (!idToken || !clientId || !savedState || savedState.provider !== 'apple') {
    res.status(400).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'apple', errorCode: 'invalid_state' }));
    return;
  }

  try {
    const claims = await verifyAppleIdToken(idToken, clientId);
    let parsedAppleName = '';
    if (typeof payloadSource.user === 'string') {
      try {
        const uObj = JSON.parse(payloadSource.user);
        const first = uObj?.name?.firstName ? String(uObj.name.firstName) : '';
        const last = uObj?.name?.lastName ? String(uObj.name.lastName) : '';
        parsedAppleName = `${first} ${last}`.trim();
      } catch {
        // ignore invalid user json
      }
    }

    const email = claims.email || '';
    const displayName = parsedAppleName || (email ? email.split('@')[0] : 'Apple ID');
    const accountKey = buildAccountKey('apple', email, claims.sub);
    const user = enrichUserWithVip({
      name: displayName,
      email,
      avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(claims.sub || displayName)}`,
      provider: 'apple',
      accountKey,
      level: 1,
    });

    const sessionToken = signSessionToken(user);
    setSessionCookie(res, sessionToken);
    const exchangeCode = crypto.randomBytes(24).toString('hex');
    oauthExchangeStore.set(exchangeCode, { user, token: sessionToken, createdAt: Date.now() });

    res.send(renderPopupResultHtml({ type: 'OAUTH_AUTH_SUCCESS', provider: 'apple', exchangeCode }));
  } catch (err) {
    console.error('Apple Sign-In callback error:', err);
    res.status(401).send(renderPopupResultHtml({ type: 'OAUTH_AUTH_ERROR', provider: 'apple', errorCode: 'invalid_apple_token' }));
  }
};

app.post(['/auth/apple/callback', '/auth/apple/callback/'], handleAppleCallback);
app.get(['/auth/apple/callback', '/auth/apple/callback/'], handleAppleCallback);

app.post('/api/auth/exchange', (req, res) => {
  if (!verifySameOriginMutation(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  cleanupAuthStores();
  const code = typeof req.body?.exchangeCode === 'string' ? req.body.exchangeCode : '';
  const record = code ? oauthExchangeStore.get(code) : undefined;
  if (code) oauthExchangeStore.delete(code);

  if (!record) {
    res.status(400).json({ error: 'Invalid or expired exchange code' });
    return;
  }

  const enriched = enrichUserWithVip(record.user);
  const refreshedToken = signSessionToken(enriched);
  setSessionCookie(res, refreshedToken);
  res.json({ user: enriched, token: refreshedToken });
});

app.get('/api/auth/me', (req, res) => {
  const user = getAuthenticatedUserFromRequest(req);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ user });
});

app.get('/api/vip/status', (req, res) => {
  const user = getAuthenticatedUserFromRequest(req);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({
    authenticated: Boolean(user),
    isPremium: Boolean(user?.isPremium),
    activeApi: user?.isPremium ? 'vip' : 'kodik',
    expiresAt: user?.premiumExpiresAt || null,
    remainingDays: user?.remainingDays || 0,
  });
});

app.post('/api/vip/redeem', (req, res) => {
  if (!verifySameOriginMutation(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const sessionUser = getAuthenticatedUserFromRequest(req);
  if (!sessionUser) {
    res.status(401).json({ error: 'Сначала войдите в аккаунт для активации VIP-промокода.' });
    return;
  }

  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!rawCode) {
    res.status(400).json({ error: 'Введите промокод.' });
    return;
  }

  if (!VIP_PROMO_CODES.has(rawCode)) {
    res.status(400).json({ error: 'Недействительный промокод. Проверьте правильность ввода.' });
    return;
  }

  const accountKey =
    typeof sessionUser.accountKey === 'string' && sessionUser.accountKey
      ? sessionUser.accountKey
      : buildAccountKey(String(sessionUser.provider || 'email'), sessionUser.email);

  const usedRecord = usedPromoCodesMap.get(rawCode);
  if (usedRecord) {
    const msg =
      usedRecord.accountKey === accountKey
        ? 'Этот промокод уже был активирован на вашем аккаунте.'
        : 'Этот промокод уже использован и больше недействителен.';
    res.status(409).json({ error: msg });
    return;
  }

  const now = Date.now();
  const existingVip = isAccountVipActive(accountKey);
  const baseStart = existingVip ? Math.max(now, Date.parse(existingVip.expiresAt)) : now;
  const expiresAt = new Date(baseStart + VIP_DURATION_MS).toISOString();

  usedPromoCodesMap.set(rawCode, {
    accountKey,
    usedAt: new Date(now).toISOString(),
  });
  vipByAccountMap.set(accountKey, {
    plan: '30days',
    activatedAt: new Date(now).toISOString(),
    expiresAt,
    promoCode: rawCode,
  });
  saveVipStore();

  const updatedUser = enrichUserWithVip({ ...sessionUser, accountKey });
  const newToken = signSessionToken(updatedUser);
  setSessionCookie(res, newToken);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({
    user: updatedUser,
    token: newToken,
    message: `VIP активирован на ${VIP_DURATION_DAYS} дней! Автоматически подключён VIP API без рекламы.`,
  });
});

app.post('/api/auth/logout', (req, res) => {
  if (!verifySameOriginMutation(req)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MB UNIVERSE Server is running on port ${PORT}`);
    console.log(`Gemini API Key configured: ${Boolean(process.env.GEMINI_API_KEY)}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
