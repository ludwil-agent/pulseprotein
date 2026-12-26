// PulseProtein — backend in pure Node (no dependencies, standard library only).
// Serves the JSON API under /api/* and, when a dist/ folder exists at the repo
// root, the frontend static files with SPA fallback.
//
// The public demo on GitHub Pages runs without this backend: everything works
// locally in the browser. This server is optional, for accounts/sync and AI.
//
// Configuration by environment variables (see ../.env.example):
//   PORT            HTTP port (default 8787)
//   DATA_DIR        folder for the data/db.json database (default: <repo root>/data)
//   TIME_ZONE       IANA time zone for "today" (default: UTC)
//   AI_API_KEY      AI key (optional; without it /api/ai/* answers
//                   501 { "error": "ai_not_configured" })
//   AI_API_URL      OpenAI-compatible base (default https://api.openai.com/v1)
//   AI_MODEL        text model (default gpt-4o-mini)
//   AI_VISION_MODEL meal-photo vision model (default: AI_MODEL)
//
// No secrets in the code: passwords stored with scrypt+salt and session tokens
// stored only hashed (SHA-256) in db.json.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SERVER_DIR, '..');
const PORT = Number(process.env.PORT) || 8787;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DIST_DIR = fs.existsSync(path.join(ROOT_DIR, 'dist'))
  ? path.join(ROOT_DIR, 'dist')
  : path.join(process.cwd(), 'dist');

const AI_API_KEY = process.env.AI_API_KEY || '';
const AI_API_URL = (process.env.AI_API_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const AI_MODEL = process.env.AI_MODEL || 'gpt-4o-mini';
const AI_VISION_MODEL = process.env.AI_VISION_MODEL || AI_MODEL;

const MAX_BODY_BYTES = 8 * 1024 * 1024; // ~8 MB (cabe foto em base64)
const TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000; // session valid for 90 days
const TIME_ZONE = process.env.TIME_ZONE || 'UTC';

// ---------------------------------------------------------------- banco JSON

function emptyDb() {
  return { users: [], logs: [], stock: [], chat: [], reminders: [] };
}

function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) return emptyDb();
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const db = emptyDb();
    for (const key of Object.keys(db)) {
      if (Array.isArray(parsed[key])) db[key] = parsed[key];
    }
    return db;
  } catch (err) {
    // Deletes nothing: keeps the corrupt file aside and starts empty.
    const backup = `${DB_FILE}.corrupt-${Date.now()}`;
    try { fs.renameSync(DB_FILE, backup); } catch { /* keep the original */ }
    console.error(`[pulseprotein] db.json unreadable (${err.message}); preserved at ${backup} and database restarted empty.`);
    return emptyDb();
  }
}

const db = loadDb();

// Atomic write: writes a temp file in the same folder and renames it.
function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

// ---------------------------------------------------------------- utilidades

function nowIso() {
  return new Date().toISOString();
}

// Today's date (YYYY-MM-DD) in the user's time zone, not the server's.
function todayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function isDateStr(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function num(v) {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name || '', createdAt: user.createdAt };
}

// Item devolvido ao frontend nunca carrega o userId interno.
function publicItem(item) {
  const { userId, ...rest } = item;
  return rest;
}

class HttpError extends Error {
  constructor(status, error, message) {
    super(message || error);
    this.status = status;
    this.error = error;
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, status, error, message) {
  sendJson(res, status, message ? { error, message } : { error });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'body_too_large', 'The request body exceeds 8 MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new HttpError(400, 'json_invalido', 'Esperado um objeto JSON.'));
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'invalid_json', 'Body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------- auth

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function issueToken(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  user.tokens = (user.tokens || []).filter(
    (t) => Date.now() - new Date(t.createdAt).getTime() < TOKEN_TTL_MS,
  );
  user.tokens.push({ hash, createdAt: nowIso() });
  return token;
}

function requireAuth(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) throw new HttpError(401, 'nao_autenticado', 'Envie Authorization: Bearer <token>.');
  const hash = crypto.createHash('sha256').update(match[1].trim()).digest('hex');
  for (const user of db.users) {
    const found = (user.tokens || []).find((t) => t.hash === hash);
    if (found) {
      if (Date.now() - new Date(found.createdAt).getTime() >= TOKEN_TTL_MS) {
        throw new HttpError(401, 'session_expired', 'Session expired; please log in again.');
      }
      return user;
    }
  }
  throw new HttpError(401, 'unauthenticated', 'Invalid token.');
}

function validateCredentials(body) {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'invalid_email', 'Provide a valid email.');
  }
  if (password.length < 6) {
    throw new HttpError(400, 'short_password', 'The password needs at least 6 characters.');
  }
  return { email, password };
}

async function handleRegister(req, res) {
  const body = await readBody(req);
  const { email, password } = validateCredentials(body);
  if (db.users.some((u) => u.email === email)) {
    throw new HttpError(409, 'email_taken', 'That email already has an account; please log in.');
  }
  const { salt, hash } = hashPassword(password);
  const user = {
    id: crypto.randomUUID(),
    email,
    name: String(body.name || '').trim(),
    passwordSalt: salt,
    passwordHash: hash,
    profile: {},
    tokens: [],
    createdAt: nowIso(),
  };
  db.users.push(user);
  const token = issueToken(user);
  saveDb();
  sendJson(res, 201, { token, user: publicUser(user) });
}

async function handleLogin(req, res) {
  const body = await readBody(req);
  const { email, password } = validateCredentials(body);
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    throw new HttpError(401, 'invalid_credentials', 'Incorrect email or password.');
  }
  const token = issueToken(user);
  saveDb();
  sendJson(res, 200, { token, user: publicUser(user) });
}

// ---------------------------------------------------------------- data

// Per-user collections: logs, stock, reminders (+ chat).
const COLLECTIONS = {
  logs: {
    // addlog: a meal or water entry for the day.
    build(body) {
      const item = { ...body };
      item.date = isDateStr(body.date) ? body.date : todayStr();
      item.type = body.type || body.kind || (num(body.waterMl ?? body.ml) !== undefined ? 'water' : 'meal');
      item.name = String(body.name || body.text || '').trim();
      const protein = num(body.protein);
      const kcal = num(body.kcal ?? body.calories);
      const waterMl = num(body.waterMl ?? body.ml);
      if (protein !== undefined) item.protein = protein; else delete item.protein;
      if (kcal !== undefined) item.kcal = kcal; else delete item.kcal;
      if (waterMl !== undefined) item.waterMl = waterMl; else delete item.waterMl;
      delete item.kind; delete item.calories; delete item.ml; delete item.text;
      if (!item.name && protein === undefined && kcal === undefined && waterMl === undefined) {
        throw new HttpError(400, 'empty_entry', 'Provide a name/text or protein, calories or water.');
      }
      return item;
    },
  },
  stock: {
    // addstock: a stock/shopping item (manual, QR Code or XML).
    build(body) {
      const item = { ...body };
      item.name = String(body.name || body.text || '').trim();
      if (!item.name) throw new HttpError(400, 'name_required', 'Provide the stock item name.');
      const protein = num(body.protein);
      const kcal = num(body.kcal ?? body.calories);
      const quantity = num(body.quantity ?? body.qty);
      if (protein !== undefined) item.protein = protein; else delete item.protein;
      if (kcal !== undefined) item.kcal = kcal; else delete item.kcal;
      if (quantity !== undefined) item.quantity = quantity; else delete item.quantity;
      delete item.text; delete item.calories; delete item.qty;
      return item;
    },
  },
  reminders: {
    // addreminder: a Mimi reminder at a time, with sound and weekdays.
    build(body) {
      const item = { ...body };
      item.time = String(body.time || '').trim();
      if (!/^\d{1,2}:\d{2}$/.test(item.time)) {
        throw new HttpError(400, 'invalid_time', 'Provide the time as HH:MM.');
      }
      item.enabled = body.enabled !== false;
      item.sound = body.sound !== false;
      item.days = Array.isArray(body.days) ? body.days : [0, 1, 2, 3, 4, 5, 6];
      if (body.label !== undefined) item.label = String(body.label);
      return item;
    },
  },
};

function userItems(collection, userId) {
  return db[collection].filter((i) => i.userId === userId);
}

async function handleCreateItem(req, res, user, collection) {
  const body = await readBody(req);
  const fields = COLLECTIONS[collection].build(body);
  const item = {
    ...fields,
    id: crypto.randomUUID(),
    userId: user.id,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  db[collection].push(item);
  saveDb();
  sendJson(res, 201, { item: publicItem(item) });
}

async function handlePatchItem(req, res, user, collection, id) {
  const item = db[collection].find((i) => i.id === id && i.userId === user.id);
  if (!item) throw new HttpError(404, 'not_found', 'Item not found.');
  const body = await readBody(req);
  // updatelog/updatestock/updatereminder: mescla campos, sem trocar id/dono.
  const { id: _id, userId: _userId, createdAt: _createdAt, ...fields } = body;
  for (const key of ['protein', 'kcal', 'calories', 'waterMl', 'ml', 'quantity', 'qty']) {
    if (key in fields) {
      const n = num(fields[key]);
      if (n === undefined) delete fields[key]; else fields[key] = n;
    }
  }
  if ('calories' in fields && !('kcal' in fields)) fields.kcal = fields.calories;
  if ('ml' in fields && !('waterMl' in fields)) fields.waterMl = fields.ml;
  delete fields.calories; delete fields.ml;
  Object.assign(item, fields, { updatedAt: nowIso() });
  saveDb();
  sendJson(res, 200, { item: publicItem(item) });
}

function handleDeleteItem(res, user, collection, id) {
  const idx = db[collection].findIndex((i) => i.id === id && i.userId === user.id);
  if (idx === -1) throw new HttpError(404, 'not_found', 'Item not found.');
  db[collection].splice(idx, 1);
  saveDb();
  sendJson(res, 200, { ok: true });
}

function totalsOf(logs) {
  const totals = { protein: 0, kcal: 0, waterMl: 0, count: logs.length };
  for (const log of logs) {
    totals.protein += num(log.protein) || 0;
    totals.kcal += num(log.kcal) || 0;
    totals.waterMl += num(log.waterMl) || 0;
  }
  totals.protein = Math.round(totals.protein * 10) / 10;
  totals.kcal = Math.round(totals.kcal);
  totals.waterMl = Math.round(totals.waterMl);
  return totals;
}

// getstate: profile, today's entries + last 30 days, stock, chat, reminders.
function handleState(res, user) {
  const today = todayStr();
  const since = addDays(today, -30);
  const logs = userItems('logs', user.id)
    .filter((l) => l.date >= since && l.date <= today)
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
  const todayLogs = logs.filter((l) => l.date === today);
  const chat = userItems('chat', user.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-100);
  sendJson(res, 200, {
    user: publicUser(user),
    profile: user.profile || {},
    today,
    logs: logs.map(publicItem),
    todayLogs: todayLogs.map(publicItem),
    todayTotals: totalsOf(todayLogs),
    stock: userItems('stock', user.id).map(publicItem),
    chat: chat.map(publicItem),
    reminders: userItems('reminders', user.id).map(publicItem),
  });
}

// saveprofile: merges the profile (goals, plan, settings) and the name, if sent.
async function handleProfile(req, res, user) {
  const body = await readBody(req);
  const { name, ...profileFields } = body;
  if (typeof name === 'string' && name.trim()) user.name = name.trim();
  user.profile = { ...(user.profile || {}), ...profileFields };
  saveDb();
  sendJson(res, 200, { user: publicUser(user), profile: user.profile });
}

// getmonth: entries for a whole month (YYYY-MM) for the goal calendar.
function handleMonth(res, user, url) {
  const month = url.searchParams.get('month') || '';
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new HttpError(400, 'mes_invalido', 'Informe ?month=YYYY-MM.');
  }
  const logs = userItems('logs', user.id)
    .filter((l) => typeof l.date === 'string' && l.date.startsWith(month))
    .sort((a, b) => (a.date + a.createdAt).localeCompare(b.date + b.createdAt));
  const days = {};
  for (const log of logs) {
    if (!days[log.date]) days[log.date] = [];
    days[log.date].push(log);
  }
  const dayTotals = {};
  for (const [date, dayLogs] of Object.entries(days)) dayTotals[date] = totalsOf(dayLogs);
  sendJson(res, 200, {
    month,
    logs: logs.map(publicItem),
    days: dayTotals,
    totals: totalsOf(logs),
  });
}

// recordchat: saves an exchange already answered instantly by Mimi, without waiting for AI.
// Accepts { user, mimi } | { question, answer } | { role, text } | { messages: [...] }.
async function handleChatRecord(req, res, user) {
  const body = await readBody(req);
  const entries = [];
  const push = (role, text) => {
    const clean = String(text || '').trim();
    if (clean) entries.push({ role, text: clean });
  };
  if (Array.isArray(body.messages)) {
    for (const m of body.messages) push(m.role === 'mimi' || m.role === 'assistant' ? 'mimi' : 'user', m.text ?? m.content);
  } else if (body.user !== undefined || body.mimi !== undefined || body.question !== undefined || body.answer !== undefined || body.reply !== undefined) {
    push('user', body.user ?? body.question ?? body.text);
    push('mimi', body.mimi ?? body.answer ?? body.reply);
  } else {
    push(body.role === 'mimi' || body.role === 'assistant' ? 'mimi' : 'user', body.text);
  }
  if (!entries.length) throw new HttpError(400, 'empty_chat', 'Nothing to save in the conversation.');
  const items = entries.map((e) => ({
    ...e, id: crypto.randomUUID(), userId: user.id, createdAt: nowIso(),
  }));
  db.chat.push(...items);
  saveDb();
  sendJson(res, 201, { items: items.map(publicItem) });
}

// cleardata: deletes the user's entries, stock and chat (profile and login stay).
function handleClearData(res, user) {
  for (const collection of ['logs', 'stock', 'chat']) {
    db[collection] = db[collection].filter((i) => i.userId !== user.id);
  }
  saveDb();
  sendJson(res, 200, { ok: true });
}

// ---------------------------------------------------------------- IA

function requireAi() {
  if (!AI_API_KEY) {
    // Honesto: sem chave configurada, nada de estimativa inventada.
    throw new HttpError(501, 'ai_not_configured');
  }
}

async function aiChat({ model, messages, temperature = 0.4 }) {
  requireAi();
  let response;
  try {
    response = await fetch(`${AI_API_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({ model, messages, temperature }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new HttpError(502, 'ai_failed', `Could not reach the AI: ${err.message}`);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new HttpError(502, 'ai_failed', `A IA respondeu ${response.status}. ${detail}`.trim());
  }
  const data = await response.json().catch(() => null);
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new HttpError(502, 'ai_failed', 'A IA respondeu sem texto.');
  }
  return text.trim();
}

// Extracts the first JSON object from the model reply (with or without ```json).
function parseJsonReply(text) {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
}

function estimateResult(text, fallbackName) {
  const parsed = parseJsonReply(text);
  if (!parsed) throw new HttpError(502, 'ai_failed', 'The AI did not return the estimate as JSON.');
  const confidence = num(parsed.confidence);
  return {
    name: String(parsed.name || fallbackName || '').trim(),
    protein: Math.round((num(parsed.protein) || 0) * 10) / 10,
    kcal: Math.round(num(parsed.kcal ?? parsed.calories) || 0),
    confidence: confidence === undefined ? null : Math.min(1, Math.max(0, confidence)),
  };
}

const ESTIMATE_SYSTEM =
  'You estimate protein and calories of foods. Reply ONLY with a valid JSON object, ' +
  'no text outside it, in the format {"name":"short food name in English","protein":grams of protein (number), ' +
  '"kcal":calories (integer),"confidence":0 to 1}. Be realistic with common portions.';

const LANG_NAMES = { en: 'English', pt: 'Brazilian Portuguese', es: 'Spanish' };
const langName = (body) => LANG_NAMES[body?.lang] || 'English';

// estimatefood: estimates protein/calories of a described food.
async function handleEstimateFood(req, res) {
  const body = await readBody(req);
  const text = String(body.text || '').trim();
  if (!text) throw new HttpError(400, 'text_required', 'Describe the food in "text".');
  const reply = await aiChat({
    model: AI_MODEL,
    temperature: 0.2,
    messages: [
      { role: 'system', content: ESTIMATE_SYSTEM },
      { role: 'user', content: `Food: ${text}` },
    ],
  });
  sendJson(res, 200, estimateResult(reply, text));
}

// estimatephoto: estimates protein/calories from the meal photo (vision).
async function handleEstimatePhoto(req, res) {
  const body = await readBody(req);
  const imageDataUrl = String(body.imageDataUrl || '');
  if (!/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(imageDataUrl)) {
    throw new HttpError(400, 'invalid_image', 'Send "imageDataUrl" as a base64 image data URL.');
  }
  const reply = await aiChat({
    model: AI_VISION_MODEL,
    temperature: 0.2,
    messages: [
      { role: 'system', content: ESTIMATE_SYSTEM },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Estimate the protein and calories of this meal in the photo, adding up everything on the plate.' },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      },
    ],
  });
  sendJson(res, 200, estimateResult(reply, 'Meal from the photo'));
}

// generateplan: meal plan or recipe from the goal and the stock.
async function handlePlan(req, res) {
  const body = await readBody(req);
  const kind = body.kind;
  if (kind !== 'mealplan' && kind !== 'recipe') {
    throw new HttpError(400, 'invalid_kind', 'Provide kind: "mealplan" or "recipe".');
  }
  const goal = body.goal ?? null;
  const stock = body.stock ?? [];
  const language = langName(body);
  const request = kind === 'mealplan'
    ? `Build a one-day meal plan (breakfast, lunch, snack and dinner) in ${language}, ` +
      'with the approximate protein of each meal and the day total, hitting the protein goal. ' +
      'Prefer the foods in stock when it makes sense.'
    : `Create a practical, protein-rich recipe in ${language}, preferably using the foods ` +
      'in stock, with ingredients, short preparation steps and approximate protein/calories per serving.';
  const reply = await aiChat({
    model: AI_MODEL,
    temperature: 0.7,
    messages: [
      {
        role: 'system',
        content: `You are Mimi, the protein assistant of PulseProtein. Reply in ${language}, ` +
          'direct and good-humored, in simple Markdown. Do not invent prices or promise health results.',
      },
      {
        role: 'user',
        content: `${request}\n\nUser goal (JSON): ${JSON.stringify(goal)}\nStock (JSON): ${JSON.stringify(stock).slice(0, 4000)}`,
      },
    ],
  });
  sendJson(res, 200, { kind, text: reply, plan: reply });
}

// talkmimi: conversation with Mimi using the real numbers of the day (state).
async function handleTalk(req, res) {
  const body = await readBody(req);
  const text = String(body.text || '').trim();
  if (!text) throw new HttpError(400, 'text_required', 'Send the message in "text".');
  const state = body.state ?? {};
  const language = langName(body);
  const reply = await aiChat({
    model: AI_MODEL,
    temperature: 0.8,
    messages: [
      {
        role: 'system',
        content:
          'You are Mimi, a little green glass heart, the protein assistant of PulseProtein. ' +
          `Reply in ${language}, short (2 to 4 sentences), with light humor and warmth. ` +
          'Answer any question, but steer difficult or personal topics back to protein and health. ' +
          'Use the real numbers of the day from the state (goal, protein already logged, water) without inventing others. ' +
          'ALWAYS end either gently pulling their ear to hit the goal, saying how many grams are left, ' +
          'or congratulating them if the goal is already hit. Vary the final sentence so it does not repeat.',
      },
      {
        role: 'user',
        content: `State of my day (JSON): ${JSON.stringify(state).slice(0, 4000)}\n\nMy message: ${text}`,
      },
    ],
  });
  sendJson(res, 200, { text: reply, reply });
}

// ---------------------------------------------------------------- static

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, url) {
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexFile)) {
    return sendError(res, 404, 'not_found', 'Frontend not built (dist/ folder missing); the API is under /api/.');
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { pathname = '/'; }
  const filePath = path.normalize(path.join(DIST_DIR, pathname));
  // Bloqueia sair da pasta dist/ (../ etc.).
  const insideDist = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + path.sep);
  if (insideDist && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': fs.statSync(filePath).size });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(filePath).pipe(res);
  }
  // SPA fallback: a route without an extension returns index.html.
  if (!path.extname(pathname)) {
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': fs.statSync(indexFile).size });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(indexFile).pipe(res);
  }
  return sendError(res, 404, 'not_found', 'File not found.');
}

// ---------------------------------------------------------------- router

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const { pathname } = url;
  const method = req.method;

  // CORS open for development (frontend on another port).
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (!pathname.startsWith('/api/')) {
    if (method === 'GET' || method === 'HEAD') return serveStatic(req, res, url);
    return sendError(res, 405, 'method_not_allowed', 'Method not allowed here.');
  }

  // Public routes
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, aiConfigured: Boolean(AI_API_KEY) });
  }
  if (method === 'POST' && pathname === '/api/auth/register') return handleRegister(req, res);
  if (method === 'POST' && pathname === '/api/auth/login') return handleLogin(req, res);

  // From here down, everything requires login.
  const user = requireAuth(req);

  if (method === 'GET' && pathname === '/api/state') return handleState(res, user);
  if (method === 'POST' && pathname === '/api/profile') return handleProfile(req, res, user);
  if (method === 'GET' && pathname === '/api/month') return handleMonth(res, user, url);
  if (method === 'POST' && pathname === '/api/chat/record') return handleChatRecord(req, res, user);
  if (method === 'DELETE' && pathname === '/api/data') return handleClearData(res, user);

  if (method === 'POST' && pathname === '/api/ai/estimate-food') return handleEstimateFood(req, res);
  if (method === 'POST' && pathname === '/api/ai/estimate-photo') return handleEstimatePhoto(req, res);
  if (method === 'POST' && pathname === '/api/ai/plan') return handlePlan(req, res);
  if (method === 'POST' && pathname === '/api/ai/talk') return handleTalk(req, res);

  const itemMatch = /^\/api\/(logs|stock|reminders)(?:\/([^/]+))?$/.exec(pathname);
  if (itemMatch) {
    const [, collection, id] = itemMatch;
    if (method === 'POST' && !id) return handleCreateItem(req, res, user, collection);
    if (method === 'PATCH' && id) return handlePatchItem(req, res, user, collection, decodeURIComponent(id));
    if (method === 'DELETE' && id) return handleDeleteItem(res, user, collection, decodeURIComponent(id));
  }

  return sendError(res, 404, 'route_not_found', `Route not found: ${method} ${pathname}`);
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    if (err instanceof HttpError) {
      // The AI 501 goes out with only the error field, as agreed.
      if (err.status === 501) return sendJson(res, 501, { error: err.error });
      return sendError(res, err.status, err.error, err.message);
    }
    console.error('[pulseprotein] unexpected error:', err);
    if (!res.headersSent) sendError(res, 500, 'internal_error', 'Internal server error.');
    else res.end();
  });
});

server.listen(PORT, () => {
  console.log(`[pulseprotein] API listening on http://localhost:${PORT} (database: ${DB_FILE}, AI: ${AI_API_KEY ? 'configured' : 'not configured'})`);
});
