# PulseProtein — project diary

## 2026-12-26 — faithful screens rebuild 💚

Wilson reviewed the first build against his original app's screens and asked
for it exactly the same. Rebuilt screen by screen:

- **Welcome screen first**, exactly like the mobile app: PULSEPROTEIN /
  SMART NUTRITION top-left, "Welcome!" pill top-right, big neon heart,
  "Hi! I'm Mimi 💚", "Your smart protein nutrition assistant." and the three
  stacked rows Monitor / Reach / Evolve. Explore and goal setup below.
- **Dialogue Center** exactly like the mobile screen: SYSTEM ACTIVE,
  SECURE BIOMETRIC CONNECTION, MIMI COGNITIVE BIO-LINK, big heart,
  MIMI: TUNED IN, wave line, press-and-hold microphone, TYPE A SECURITY
  QUESTION, and Diary / TALK TO MIMI / Stock at the bottom.
- **Character redrawn to the original**: pure black background, neon outline
  heart, hollow "+" eyes (left bigger), faint brow arcs, straight mouth
  line, neon beauty-mark dot, dark glass with the protein liquid inside.
  No halo.
- Dashboard, calendar, meal photo, stock, goals, reminders, weekly report,
  three-dot menu and every other function kept; English first, EN/PT/ES
  switcher. Verified with 27 automated tests, simulated clicks through
  welcome → dashboard → dialogue center → typed log → diary → calendar →
  photo, and screenshot comparison against the original screens.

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

## 2026-12-26 — Healthy / watch categories (Mayur Nayak's suggestion) ✅
- Every food in the 224-food database is now categorized 💚 healthy or
  ⚠️ watch (honest criterion: ultra-processed, deep-fried, processed meat,
  sugary drinks/sweets, alcohol = watch; natural foods = healthy).
  58 watch foods each point to a healthier alternative in the database.
- Logging a watch food: Mimi shows the category and gently suggests the
  swap, no judgment ("I drank a can of soda" → coconut water). Healthy
  logs get a little praise. Works in EN/PT/ES; "is soda healthy?" /
  "refrigerante é saudável?" answered without logging.
- Badges in Meals (estimate + today list), Stock and Diary, in the same
  black + neon-green identity; welcome and Dialogue Center screens intact.
- Tests: 35/35 automated (27 previous + 8 new health tests) and 13/13
  simulated clicks in a real browser (welcome → explore → dialogue center
  → watch swap reply → healthy praise → health question → diary badges →
  meals estimate badge → PT badge), screenshot checked, no page errors.
- Version 0.2.0. License/NOTICE unchanged.

## 2026-12-26 — Expanded food & drink database: 224 → 605 ✅
- Wilson asked to include every food and drink possible. Added 381 items:
  more meat cuts, poultry, fish/seafood (tambaqui, pirarucu, crab, lobster,
  sushi, temaki, ceviche), cheeses, grains/breads/pasta, legumes, vegetables,
  fruits, nuts/seeds, Brazilian dishes and snacks, fast food, sweets, and
  96 drinks/liquids total (juices, sodas, coffees, teas, energy drinks,
  alcohol, shakes, plant milks) plus supplements (whey isolate, casein,
  plant protein...). Values approximate per 100g/ml, TACO/USDA line.
- Every item categorized 💚 healthy / ⚠️ watch; 171 watch foods point to a
  healthier swap. Aliases in EN/PT/ES; quantities g/oz/lb/cups/spoons/dozen.
- Same 605-item base applied to the private Brazilian counterpart and
  packaged for its mobile app. Tests: 36/36 automated + simulated
  conversations in EN/PT/ES (sushi + energy drink, tambaqui, caipirinha).
- Version 0.3.0. License/NOTICE unchanged.

## 2026-12-26 — World food database: 605 → 1,118 ✅
- Wilson asked to catalog every food and drink — Brazilian, American and
  world (imports/exports) — with the protein of each one ready when a person
  says "I ate X". Added 513 items: BR/US beef cuts (ribeye/bife ancho,
  T-bone, tomahawk, wagyu, cupim...), pork, poultry, lamb/goat, world fish
  and seafood (dourado, surubim, halibut, walleye, lagostim...), processed
  meats (pastrami, bratwurst, jamón ibérico...), world cheeses (catupiry,
  monterey jack, manchego, gruyère...), grains/flours, US breakfast cereals,
  breads (bagel, cornbread, naan, sourdough...), pastas (spaghetti, ramen,
  udon, mac and cheese...), legumes, vegetables/herbs, world fruits
  (pitanga, caju, dragon fruit/pitaia, rambutan...), nuts/seeds, BR/US
  sweets, BR/US/world dishes (tacacá, maniçoba, clam chowder, gumbo, chili,
  pad thai, bibimbap...), fast food, sauces/oils/condiments, supplements and
  140 drinks/liquids total (cola/guarana sodas, juices, coffees, teas,
  cocktails...). Values approximate per 100g/ml, TACO/USDA line — estimates,
  declared as such.
- Every item categorized 💚 healthy / ⚠️ watch; 352 watch foods point to a
  healthier swap. Aliases EN/PT/ES. Dish names containing "and/e" (mac and
  cheese, rice and beans) now log as one food.
- Same 1,118-item base applied to the private Brazilian counterpart and
  packaged for its mobile app. Version 0.4.0. License/NOTICE unchanged.

## 2026-12-27 — Calorie counter balance (Ilia Gagloev's suggestion) ✅
- Ilia pointed out on AI Lounge that eating too many eggs passes 100% of
  the protein goal while calories keep adding up. Now the home screen
  shows the calorie balance ("🔥 X kcal left today", near-goal and
  over-goal warnings, and "protein goal reached · X kcal left — extra
  bites only add calories"), Mimi warns in conversation when protein is
  past 100% and calories keep counting, and "How many calories today?"
  answers with the balance in EN/PT/ES.
- Same counter applied to the private Brazilian counterpart (web) and
  specified for its mobile app, per Wilson's rule: protein-app changes
  go to all of them. Tests: 37/37. Version 0.5.0. License/NOTICE unchanged.

- 2026-12-30: Added discreet "💚 Support the creator" button linking to https://ko-fi.com/ludwilunity (approved by Wilson; voluntary support, PayPal via Ko-fi).
