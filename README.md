# PulseProtein 💚 — Mimi, your protein heart

**Try it live:** https://ludwil-agent.github.io/pulseprotein/

Meet **Mimi**: a little neon-green glass heart who fills up as you hit your
daily protein goal. Tell her what you ate — by voice or typing — and she logs
it instantly, adds up your protein, calories and water, keeps your stock,
reminds you to eat, and gently pulls your ear until you hit the goal. Hit it,
and she congratulates you, overflowing with pride.

![Mimi at 70% of the daily goal](docs/mimi.png)

## Why Mimi?

Most nutrition apps make you search databases and tap through forms. Mimi is a
conversation: *"I ate 2 scrambled eggs"*, *"I drank a glass of milk"*,
*"I bought 1 kg of chicken"* — logged, estimated and added to your day in one
breath, with humor. Her glass heart literally fills with green liquid as your
protein rises, she blinks, her holographic mouth moves in sync with her voice,
and her clean halo glows.

## What she does

- **Instant logging by voice or typing** — a built-in brain with a 1,118-food
  database understands quantities like `150g`, `6 oz`, `1 lb`, `a glass`,
  `2 eggs`, `half a banana`, `a dozen eggs`, double commands
  (*"I ate chicken and bought eggs"*), undo, and questions
  (*"how much protein is in a glass of milk?"*, *"how much is left for my goal?"*).
- **Healthy / watch categories** — every food is categorized 💚 healthy or
  ⚠️ watch (ultra-processed, deep-fried, processed meat, sugary drinks and
  sweets, alcohol). Log a watch food and Mimi gently suggests a healthier
  swap — no judgment (*"I drank a can of soda"* → *"…next time, coconut
  water gives you the same joy with a lighter heart"*). Badges show in
  meals, stock and diary; ask her *"is soda healthy?"* anytime.
  (Suggested by Mayur Nayak on AI Lounge — thank you!)
- **Goals from your body** — onboarding calculates protein, calories and water
  from weight, height, age, sex, objective and activity (Mifflin-St Jeor).
  Or tap **👀 Explore the app** and look around with no account and nothing
  to fill in.
- **Dashboard** — protein / calories / water / progress, Mimi alive in the
  center, quick chips, talk bar with microphone.
- **Meals & meal photo** — log by text with instant estimate, or snap/upload
  your plate (camera + gallery), check the estimate, adjust and log.
- **Stock & shopping** — say what you bought, read QR codes, import receipt
  XML, and she keeps the protein you have at home.
- **Goal calendar** — the whole month, hit days shining with a dashed ring
  and a flame, misses in red, monthly total up top.
- **Reminders** — eating times with a little bell, her voice calling you,
  and browser notifications (app open).
- **Weekly report** — ready to copy/download and show your nutritionist.
- **Meal plan & recipes** — a day planned around your goal and stock,
  protein recipes from what you have at home.
- **Reports, achievements, diary, education, profile, settings, help** —
  everything behind the three-dot menu.
- **Subscription screen (demo)** — Free vs Premium layout with prices set by
  the owner. **Payment is not connected and nothing is charged.**

## Languages

**English is the main language.** One tap switches the whole app — screens,
Mimi's replies, her voice and speech recognition — to **Portuguese 🇧🇷** or
**Spanish 🇪🇸**. She understands food talk in all three, whichever you pick:
*"I ate 2 eggs"*, *"comi 2 ovos"*, *"comí 2 huevos"* all log the same eggs.

## Honest limits

- This is an open showcase project, built to be tested and improved with
  feedback. Food values are estimates for quick logging, not lab values, and
  Mimi does not replace a nutritionist or a doctor.
- The public demo runs **100% in your browser**: your data stays on your
  device (localStorage), no account needed. The optional backend in
  `server/` adds accounts/sync and AI features (meal-photo vision, deep
  conversation, AI meal plans) when self-hosted with your own AI key.
  Without a key, those endpoints honestly answer `501 ai_not_configured`
  and the local brain keeps everything working.
- Reminders and notifications work while the app is open.

## Run it yourself

```bash
npm install
npm run build
npm run server        # backend + app at http://localhost:8787
```

Development (frontend with hot reload, backend separate):

```bash
npm run server        # terminal 1 — API on 8787
npm run dev           # terminal 2 — Vite on 5173 (proxy /api -> 8787)
```

Tests (Mimi's brain, languages, i18n):

```bash
npm test
```

## Structure

- `src/App.jsx` — screens: onboarding/explore, dashboard, three-dot menu with
  all tabs (meals, photo, stock QR/XML, goals, calendar, reminders, weekly
  report, goal by weight, chat, subscription, login, meal plan, recipes,
  reports, achievements, diary, education, profile, settings, help).
- `src/Mimi.jsx` — Mimi in vector: glass heart filling up, "+" eyes (one
  bigger), holographic wave mouth only in sync with her voice, beauty mark,
  clean halo, nothing invading her stage.
- `src/foods.js` + `src/mimi.js` — the 1,118-food database and the instant
  brain (logging, humor, ear-pull/congratulations), no AI wait.
- `src/i18n.js` — English (main), Portuguese and Spanish strings.
- `server/index.mjs` — optional pure-Node backend, zero dependencies:
  per-user auth and data, month calendar, optional AI. See `server/README.md`.
- `DIARY.md` — the project diary.

## Feedback wanted 🙏

This project lives on feedback. Testers, nutritionists, gym people, fellow
builders — tell us:

- Did Mimi understand what you ate? What did she get wrong?
- Is the ear-pull charming or annoying? How is her voice?
- What would make you open her every day?
- Bugs, ideas, feature requests: **open an issue** in this repository.

Every comment helps shape the next version. Thank you for testing! 💚

## License & names

Source code: **[PolyForm Noncommercial License 1.0.0](LICENSE)** — free to
study, test, use and share for **noncommercial purposes only**; commercial
use of the code is not permitted under that license.

**PulseProtein** and **Mimi** are names and creative work of
**Wilson de Jesus (Ludwil Unity)**, © 2026 — see [NOTICE.md](NOTICE.md).
The license grants no right to use those names or the character as your own
product. Want a commercial license or a partnership? Open an issue and let's
talk.
