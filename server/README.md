# PulseProtein backend (optional)

Pure Node, zero dependencies (standard library only). The public demo on
GitHub Pages does **not** need this server — everything works locally in the
browser. Self-host this backend when you want accounts/sync across devices
and the AI features.

## Run

```bash
npm run build         # build the frontend into dist/
npm run server        # API + app at http://localhost:8787
```

Configuration by environment variables — see `../.env.example`
(`PORT`, `DATA_DIR`, `TIME_ZONE`, `AI_API_KEY`, `AI_API_URL`, `AI_MODEL`,
`AI_VISION_MODEL`). No secrets in the code: passwords are stored with
scrypt+salt and session tokens only hashed (SHA-256) in `data/db.json`
(kept out of Git).

## API

Public:

| Route | What it does |
| --- | --- |
| `GET /api/health` | `{ ok, aiConfigured }` |
| `POST /api/auth/register` | `{ name, email, password }` → `{ token, user }` |
| `POST /api/auth/login` | `{ email, password }` → `{ token, user }` |

Authenticated (`Authorization: Bearer <token>`):

| Route | What it does |
| --- | --- |
| `GET /api/state` | profile, today's entries + last 30 days, stock, chat, reminders |
| `POST /api/profile` | merges the profile (goals, plan, settings, language) |
| `GET /api/month?month=YYYY-MM` | entries for a whole month (goal calendar) |
| `POST /api/logs` · `PATCH/DELETE /api/logs/:id` | meal/water entries |
| `POST /api/stock` · `PATCH/DELETE /api/stock/:id` | stock/shopping items |
| `POST /api/reminders` · `PATCH/DELETE /api/reminders/:id` | Mimi reminders |
| `POST /api/chat/record` | saves an exchange already answered instantly by Mimi |
| `DELETE /api/data` | deletes entries, stock and chat (profile/login stay) |

AI (optional, needs `AI_API_KEY`; without it: `501 { "error": "ai_not_configured" }`):

| Route | What it does |
| --- | --- |
| `POST /api/ai/estimate-food` | `{ text }` → `{ name, protein, kcal, confidence }` |
| `POST /api/ai/estimate-photo` | `{ imageDataUrl, lang }` → same estimate from the plate photo (vision) |
| `POST /api/ai/plan` | `{ kind: "mealplan" \| "recipe", goal, stock, lang }` → `{ text }` |
| `POST /api/ai/talk` | `{ text, state, lang }` → `{ reply }` — Mimi with humor, steering back to protein/health and ending with the ear-pull (grams left) or congratulations, using the real numbers of the day |

`lang` is `en` (default), `pt` or `es` — AI replies follow the app language.

Errors come back as `{ error, message }` with honest HTTP statuses
(400/401/404/405/409/413/502). The frontend is served from `dist/` when it
exists, with SPA fallback.
