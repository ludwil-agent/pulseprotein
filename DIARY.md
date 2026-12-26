# PulseProtein — project diary

## 2026-12-26 — v0.1.0, born in public 💚

PulseProtein is the open, English-first showcase version of a protein-goal
app idea by Wilson de Jesus (Ludwil Unity): a little neon-green glass heart
named **Mimi** who fills up as you hit your daily protein goal, chats by
voice and typing, logs meals/stock/water instantly, and gently pulls your
ear until the goal is hit.

What shipped in v0.1.0:

- Same screens, colors, fonts and character as the original app: onboarding
  with goal calculation, dashboard with Mimi alive in the center, three-dot
  menu with meals, meal photo (camera + gallery), stock (QR + receipt XML),
  goals, goal calendar, reminders, weekly report, goal by weight, chat,
  subscription demo, login, meal plan, recipes, reports, achievements,
  diary, education, profile, settings and help.
- **English as the main language**, with a language switcher for Portuguese
  and Spanish — screens, Mimi's replies, voice and speech recognition.
  She understands food talk in all three languages.
- **Explore mode**: open to everyone, no account, nothing to fill in.
  The public demo runs 100% in the browser; data stays on the device.
- 224-food database in English (Portuguese/Spanish aliases kept), quantities
  in g/kg/ml and oz/lb, household measures, double commands, undo.
- Rights protected as agreed with the owner: PolyForm Noncommercial
  License 1.0.0 (no commercial use of the code), PulseProtein and Mimi
  declared as Wilson's names/character in NOTICE.md.
- Payment not connected, nothing charged, no prices invented
  (subscription screen is an honest demo with owner-editable prices).

Next, guided by feedback: real-device voice testing, meal-photo AI with a
real key, accounts/sync hosting, and whatever testers ask for most.

## 2026-12-26 — Published ✅
- Public repo: https://github.com/ludwil-agent/pulseprotein
- Live demo (GitHub Pages, gh-pages branch): https://ludwil-agent.github.io/pulseprotein/ — verified HTTP 200, assets loading, no old branding in the live bundle.
- Tests: 27/27 automated (brain + i18n parity) and 27/27 simulated-click UI checks (explore mode, EN/PT/ES switching, logging by talking, water chip, meals, calendar, subscription honesty, photo screen, feedback link, persistence).
- Secret/personal-data scan clean before publishing; commit author uses GitHub noreply email.
- Showcase texts ready for AI Lounge, Product Hunt, Indie Hackers, Dev.to, Reddit and X.
