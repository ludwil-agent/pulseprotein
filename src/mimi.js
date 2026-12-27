// Mimi's brain — pure logic, no DOM, importable in the browser and in Node.
// Instant replies, no AI needed: understands food/drink/stock logging, water,
// undo, questions about the day, and steers any other question back to
// protein and health with humor, always ending with a gentle ear-pull
// (or congratulations when the goal is hit).
//
// English is the main language. She also understands Portuguese and basic
// Spanish input, and replies in the chosen language: 'en' (default), 'pt', 'es'.

import { FOODS, foodHealth } from './foods.js';

export { foodHealth };

// ---------------------------------------------------------------------------
// Normalization and food lookup
// ---------------------------------------------------------------------------

/** Lowercase, no accents, decimal comma becomes a dot, punctuation becomes space. */
export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/½/g, ' 1/2 ')
    .replace(/¼/g, ' 1/4 ')
    .replace(/[^a-z0-9./\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Alias index, longest first: "coffee with milk" beats "milk",
// "cheese bread" beats "bread"/"cheese".
const ALIAS_INDEX = FOODS.flatMap((food) =>
  [food.name, ...(food.aliases ?? [])].map((alias) => {
    const aliasNorm = normalize(alias);
    return {
      food,
      alias: aliasNorm,
      regex: new RegExp(`(^|[^a-z0-9])(${escapeRegExp(aliasNorm)})(?=$|[^a-z0-9])`),
    };
  }),
)
  .filter((entry, i, all) => all.findIndex((e) => e.alias === entry.alias && e.food === entry.food) === i)
  .sort((a, b) => b.alias.length - a.alias.length);

/** Best internal match: { food, alias, index } or null. */
function findFoodMatch(text) {
  const t = normalize(text);
  if (!t) return null;
  for (const entry of ALIAS_INDEX) {
    const m = entry.regex.exec(t);
    if (m) return { food: entry.food, alias: entry.alias, index: m.index + m[1].length };
  }
  return null;
}

/** Food from the database that best matches the text (longest alias), or null. */
export function findFood(text) {
  return findFoodMatch(text)?.food ?? null;
}

// ---------------------------------------------------------------------------
// Spoken quantity -> grams (or ml, for liquids)
// ---------------------------------------------------------------------------

const WORD_NUMBERS = {
  // English
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5,
  // Portuguese
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  meio: 0.5, meia: 0.5,
  // Spanish
  uno: 1, una: 1, dos: 2, cuatro: 4, cinco: 5, seis: 6, siete: 7,
  ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, medio: 0.5, media: 0.5,
};
const NUM_SRC = String.raw`(\d+(?:\.\d+)?(?:/\d+)?|an|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|meia|meio|uno|una|dos|cuatro|siete|ocho|nueve|diez|once|doce|medio|media)`;

function numValue(token) {
  if (token == null) return null;
  if (Object.prototype.hasOwnProperty.call(WORD_NUMBERS, token)) return WORD_NUMBERS[token];
  if (token.includes('/')) {
    const [a, b] = token.split('/').map(Number);
    return b ? a / b : null;
  }
  const n = Number(token);
  return Number.isFinite(n) ? n : null;
}

// Household measures -> grams/ml of 1 measure, depending on the food.
function measureGrams(measure, food) {
  const unit = food?.unitGrams ?? 100;
  switch (measure) {
    case 'teaspoon': case 'tsp': case 'colher de cha': case 'cucharadita': return 5;
    case 'tablespoon': case 'tbsp': case 'colher de sopa': case 'colher': case 'cucharada': return 15;
    case 'glass': case 'copo': case 'vaso': return 200;
    case 'cup': case 'xicara': case 'taza': return food?.liquid ? 240 : 150;
    case 'plate': case 'prato': case 'plato': return 350;
    case 'slice': case 'fatia': case 'rebanada': return food?.unitName === 'slice' ? unit : 30;
    case 'bottle': case 'garrafa': case 'botella': return 500;
    case 'mug': case 'caneca': return 300;
    case 'bowl': case 'tigela': case 'cuenco': return 300;
    case 'ladle': case 'concha': return 100;
    case 'scoop': case 'dose': return food?.unitName === 'scoop' ? unit : 30;
    case 'can': case 'lata': return food?.unitName === 'can' ? unit : 350;
    case 'piece': case 'unidade': case 'unidad': return unit;
    case 'serving': case 'porcao': case 'porcion': return unit;
    default: return unit;
  }
}

const MEASURE_SRC = String.raw`(tablespoons|tablespoon|teaspoons|teaspoon|tbsp|tsp|glasses|glass|cups|cup|slices|slice|plates|plate|bowls|bowl|bottles|bottle|mugs|mug|scoops|scoop|cans|can|pieces|piece|servings|serving|colheres de cha|colher de cha|colheres de sopa|colher de sopa|colheres|colher|copos|copo|xicaras|xicara|pratos|prato|fatias|fatia|garrafas|garrafa|canecas|caneca|tigelas|tigela|conchas|concha|doses|dose|unidades|unidade|porcoes|porcao|cucharadas|cucharada|cucharaditas|cucharadita|vasos|vaso|tazas|taza|platos|plato|rebanadas|rebanada|botellas|botella|latas|lata|unidades|unidad|porciones|porcion)`;

const SINGULAR_MEASURE = {
  'colheres de cha': 'colher de cha',
  'colheres de sopa': 'colher de sopa',
  colheres: 'colher',
  porcoes: 'porcao',
  glasses: 'glass',
  porciones: 'porcion',
};

function singularMeasure(m) {
  return SINGULAR_MEASURE[m] ?? m.replace(/s$/, '');
}

/**
 * Estimated grams from how people talk:
 * "150g", "6 oz", "1 lb", "half a kilo", "500 ml", "a liter", "a glass" (200ml),
 * "3 tablespoons" (15g each), "a cup", "a plate" (350g), "2 slices",
 * "2 eggs", "two eggs", "half a banana", "a dozen eggs" — and the same in
 * Portuguese/Spanish. With no spoken quantity, 1 typical unit of the food.
 */
export function parseQuantity(text, food) {
  const t = normalize(text);
  const unit = food?.unitGrams ?? 100;
  if (!t) return unit;

  // 1) Explicit weight/volume: 150g, 1.5 kg, 6 oz, 1 lb, 500ml, a liter and a half
  const explicit = new RegExp(String.raw`\b${NUM_SRC}(?:\s+(?:a|an|de)\s+|\s*)(kg|kilos?|quilos?|pounds?|lbs?|ounces?|oz|grams?|gramas?|g|ml|liters?|litros?|l)\b`).exec(t);
  if (explicit) {
    const n = numValue(explicit[1]);
    const u = explicit[2];
    let factor = 1;
    if (u === 'kg' || u.startsWith('kilo') || u.startsWith('quilo') || u === 'l' || u.startsWith('liter') || u.startsWith('litro')) factor = 1000;
    else if (u.startsWith('pound') || u.startsWith('lb')) factor = 453.6;
    else if (u.startsWith('ounce') || u === 'oz') factor = 28.35;
    let grams = n * factor;
    if (/\band a half\b|\be mei[oa]\b|\by medio\b/.test(t.slice(explicit.index + explicit[0].length))) grams += 0.5 * factor;
    return grams;
  }

  // 2) Dozen: "a dozen eggs", "half a dozen", "uma dúzia de ovos"
  const dozen = new RegExp(String.raw`(?:\b${NUM_SRC}\s+(?:a\s+)?)?\b(?:dozen|duzia|docena)\b`).exec(t);
  if (dozen) return (numValue(dozen[1]) ?? 1) * 12 * unit;

  // 3) Household measures (the first one; "tablespoon" beats "spoon")
  const measureRe = new RegExp(String.raw`(?:\b${NUM_SRC}\s+(?:of\s+|de\s+)?)?\b${MEASURE_SRC}\b`, 'g');
  let best = null;
  for (const m of t.matchAll(measureRe)) {
    const measure = singularMeasure(m[2]);
    const candidate = {
      index: m.index,
      length: m[0].length,
      grams: (numValue(m[1]) ?? 1) * measureGrams(measure, food),
      base: measureGrams(measure, food),
    };
    if (!best || candidate.index < best.index ||
        (candidate.index === best.index && candidate.length > best.length)) {
      best = candidate;
    }
  }
  if (best) {
    let grams = best.grams;
    if (/\bmetade\b|\bmitad\b/.test(t)) grams = best.base / 2;
    else if (/\band a half\b|\be mei[oa]\b|\by medio\b/.test(t)) grams += best.base / 2;
    return grams;
  }

  // 4) Half of the unit: "half the banana" (half + food handled by counting),
  //    "metade da banana", "la mitad del plátano"
  if (/\bmetade\b|\bmitad\b/.test(t)) return unit / 2;

  // 5) Counting: number stuck to the food ("2 eggs", "two eggs", "half a banana"),
  //    at the start of the sentence, or right after the verb ("I had two").
  const match = food ? findFoodMatch(t) : null;
  const aliasSrc = match && match.food === food ? escapeRegExp(match.alias) : null;
  const countPatterns = [
    aliasSrc ? new RegExp(String.raw`\b${NUM_SRC}\s+(?:of\s+|de\s+|del\s+)?(?:a\s+|an\s+)?${aliasSrc}(?=$|[^a-z0-9])`) : null,
    new RegExp(String.raw`^${NUM_SRC}\b`),
    new RegExp(String.raw`\b(?:ate|eat|had|drank|drink|bought|buy|comi|comemos|bebi|bebemos|tomei|tomamos|mandei|devorei|comprei|compramos|almocei|jantei|lanchei|compre|bebio)\s+${NUM_SRC}\b`),
    aliasSrc ? new RegExp(String.raw`${aliasSrc}\s+${NUM_SRC}\b`) : null,
  ].filter(Boolean);
  for (const pattern of countPatterns) {
    const m = pattern.exec(t);
    if (m) {
      let grams = numValue(m[1]) * unit;
      if (/\band a half\b|\be mei[oa]\b|\by medio\b/.test(t)) grams += unit / 2;
      return grams;
    }
  }

  // 6) No quantity: 1 typical unit.
  return unit;
}

// ---------------------------------------------------------------------------
// Estimating one food
// ---------------------------------------------------------------------------

const round1 = (n) => Math.round(n * 10) / 10;

function estimateWithFood(text, grams) {
  const food = typeof text === 'object' && text !== null && 'proteinPer100' in text
    ? text
    : findFood(text);
  if (!food) return null;
  const g = grams == null ? parseQuantity(text, food) : Number(grams);
  if (!Number.isFinite(g) || g <= 0) return null;
  return {
    food,
    name: food.name,
    grams: round1(g),
    protein: round1((food.proteinPer100 * g) / 100),
    kcal: Math.round((food.kcalPer100 * g) / 100),
  };
}

/**
 * { name, grams, protein, kcal, health, alternative } for the spoken food,
 * or null if unknown. health is 'healthy' | 'watch' (see foods.js);
 * alternative is the healthier swap's name for 'watch' foods, else null.
 */
export function estimateFood(nameOrText, grams) {
  const est = estimateWithFood(nameOrText, grams);
  if (!est) return null;
  const health = foodHealth(est.food);
  return {
    name: est.name, grams: est.grams, protein: est.protein, kcal: est.kcal,
    health: health?.category ?? null,
    alternative: health?.alternative?.name ?? null,
  };
}

// ---------------------------------------------------------------------------
// Onboarding goals (same math as the original app)
// ---------------------------------------------------------------------------

/**
 * Goals from weight (kg), height (cm or m), age, sex, goal and activity.
 * Protein g/kg: gym 2.0, muscle gain 2.2, weight loss 2.0, health 1.2.
 * Calories: Mifflin-St Jeor x activity, +300 muscle / +200 gym /
 * -500 weight loss (minimum 1200 kcal). Water: 35ml/kg.
 * Accepts English, Portuguese and Spanish labels. Null if weight/height invalid.
 */
export function calcGoals({ weight, height, age, sex, goal, activity } = {}) {
  const w = Number(weight);
  let h = Number(height);
  if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) return null;
  if (h <= 3) h *= 100; // height in meters (1.80) becomes cm
  const a = Number.isFinite(Number(age)) && Number(age) > 0 ? Number(age) : 30;
  const female = /^(f|fem|mulh|mujer|woman)/.test(normalize(sex));
  const g = normalize(goal);

  let proteinPerKg = 1.2;
  let kcalAdjust = 0;
  if (/massa|hipertrofia|muscle|mass|masa/.test(g)) { proteinPerKg = 2.2; kcalAdjust = 300; }
  else if (/emagrec|perder|weight ?loss|fat ?loss|lose|adelgaz|perdida/.test(g)) { proteinPerKg = 2.0; kcalAdjust = -500; }
  else if (/academia|treino|muscul|gym|training|workout|gimnasio|entrenamiento/.test(g)) { proteinPerKg = 2.0; kcalAdjust = 200; }
  else if (/saude|health|salud/.test(g)) { proteinPerKg = 1.2; kcalAdjust = 0; }

  let activityFactor;
  if (typeof activity === 'number' && activity >= 1 && activity <= 2.5) {
    activityFactor = activity;
  } else {
    const act = normalize(activity);
    if (/muito|atleta|athlete|very/.test(act)) activityFactor = 1.9;
    else if (/ativo|intenso|alto|intense|active|high/.test(act)) activityFactor = 1.725;
    else if (/moder/.test(act)) activityFactor = 1.55;
    else if (/sedent/.test(act)) activityFactor = 1.2;
    else activityFactor = 1.375; // light (default)
  }

  const bmr = 10 * w + 6.25 * h - 5 * a + (female ? -161 : 5);
  const kcalGoal = Math.max(1200, Math.round((bmr * activityFactor + kcalAdjust) / 10) * 10);
  const heightM = h / 100;

  return {
    proteinGoal: Math.round(w * proteinPerKg),
    kcalGoal,
    waterGoal: Math.round(w * 35),
    bmi: round1(w / (heightM * heightM)),
    healthyWeightMin: round1(18.5 * heightM * heightM),
    healthyWeightMax: round1(24.9 * heightM * heightM),
  };
}

// ---------------------------------------------------------------------------
// Phrases by language (English is the main one)
// ---------------------------------------------------------------------------

const PHRASES = {
  en: {
    missing: [
      (m) => `And hey, gentle ear-pull from me: you still need ${m}g of protein to hit today's goal!`,
      (m) => `Now focus: ${m}g of protein left to close today's goal!`,
      (m) => `Your little heart here is counting: ${m}g of protein left for today's goal, let's go!`,
      (m) => `No running from me: ${m}g of protein left to hit today's goal!`,
      (m) => `Note from Mimi: ${m}g of protein left for today's goal — a protein snack fixes that!`,
    ],
    congrats: [
      () => 'And congratulations: protein goal hit today! I am overflowing with pride here!',
      () => 'Goal hit! Congratulations, you crushed the protein today!',
      () => "That's it: protein goal hit! My little heart is full and shining!",
      () => 'Congratulations, protein champion: goal hit today, time to celebrate!',
      () => 'Goal hit! Now just keep the rhythm and mind your water too!',
    ],
    noGoal: [
      () => "And let's hit your protein goal today!",
      () => 'Tell me what you eat and I will keep adding up your protein here!',
      () => 'Focus on protein today: your little heart thanks you!',
    ],
    humor: [
      "Haha, that one I leave to the philosophers! My thing is protein and health: tell me, have you eaten anything protein-y today?",
      "Look, I'm just a little neon-green heart, but protein I know everything about! Shall we take care of your goal?",
      'That is a hard one! While the universe decides, how about a protein snack to think better?',
      'Good question! My official answer involves protein, water and a holographic little smile. Have you had water today?',
      'I dodge, I swerve, but I always land in the same place: your health! How is the protein going?',
      "Hmm, mysteries of life... What is no mystery is that your body loves protein. Tell me what you ate today?",
    ],
  },
  pt: {
    missing: [
      (m) => `E ó, puxando sua orelha com carinho: ainda faltam ${m}g de proteína pra bater a meta de hoje, hein!`,
      (m) => `Agora foco, hein: faltam ${m}g de proteína pra fechar a meta de hoje!`,
      (m) => `Seu coraçãozinho aqui tá contando: faltam ${m}g de proteína pra meta de hoje, bora!`,
      (m) => `Não foge de mim não: faltam ${m}g de proteína pra bater a meta de hoje!`,
      (m) => `Recadinho da Mimi: faltam ${m}g de proteína pra meta de hoje — um lanchinho proteico resolve!`,
    ],
    congrats: [
      () => 'E parabéns: meta de proteína batida hoje! Tô transbordando de orgulho aqui!',
      () => 'Meta batida, hein! Parabéns, hoje você arrasou na proteína!',
      () => 'Isso aí: meta de proteína batida! Meu coraçãozinho tá cheinho e brilhando!',
      () => 'Parabéns, campeão da proteína: meta batida hoje, pode comemorar!',
      () => 'Meta batida! Agora é só manter o ritmo e cuidar da água também, hein!',
    ],
    noGoal: [
      () => 'E bora bater sua meta de proteína de hoje, hein!',
      () => 'Me conta o que você comer que eu vou somando sua proteína aqui!',
      () => 'Foco na proteína hoje, hein: seu coraçãozinho agradece!',
    ],
    humor: [
      'Haha, essa eu deixo pros filósofos! Meu negócio é proteína e saúde: me conta, já comeu alguma coisinha proteica hoje?',
      'Olha, eu sou só um coraçãozinho verde neon, mas de proteína eu entendo tudo! Bora cuidar da sua meta?',
      'Essa é difícil, hein! Enquanto o universo decide, que tal um lanchinho com proteína pra pensar melhor?',
      'Boa pergunta! Minha resposta oficial envolve proteína, água e um sorrisinho holográfico. Já bebeu água hoje?',
      'Eu contorno, eu desvio, mas caio sempre no mesmo lugar: sua saúde! Como tá a proteína por aí?',
      'Hmm, mistérios da vida... O que não é mistério é que seu corpo adora proteína. Me conta o que você comeu hoje?',
    ],
  },
  es: {
    missing: [
      (m) => `Y oye, tirón de oreja con cariño: ¡todavía te faltan ${m}g de proteína para la meta de hoy!`,
      (m) => `Ahora foco: ¡faltan ${m}g de proteína para cerrar la meta de hoy!`,
      (m) => `Tu corazoncito aquí está contando: faltan ${m}g de proteína para la meta de hoy, ¡vamos!`,
      (m) => `No huyas de mí: ¡faltan ${m}g de proteína para la meta de hoy!`,
      (m) => `Recadito de Mimi: faltan ${m}g de proteína para la meta de hoy — ¡un snack proteico lo resuelve!`,
    ],
    congrats: [
      () => '¡Y felicidades: meta de proteína cumplida hoy! ¡Estoy desbordando de orgullo!',
      () => '¡Meta cumplida! Felicidades, hoy arrasaste con la proteína.',
      () => '¡Eso es: meta de proteína cumplida! ¡Mi corazoncito está llenito y brillando!',
      () => 'Felicidades, campeón de la proteína: meta cumplida hoy, ¡a celebrar!',
      () => '¡Meta cumplida! Ahora a mantener el ritmo y cuidar el agua también.',
    ],
    noGoal: [
      () => '¡Y vamos a cumplir tu meta de proteína de hoy!',
      () => '¡Cuéntame lo que comes y voy sumando tu proteína aquí!',
      () => 'Foco en la proteína hoy: ¡tu corazoncito te lo agradece!',
    ],
    humor: [
      '¡Jaja, esa se la dejo a los filósofos! Lo mío es la proteína y la salud: cuéntame, ¿ya comiste algo proteico hoy?',
      'Mira, soy solo un corazoncito verde neón, ¡pero de proteína lo sé todo! ¿Cuidamos tu meta?',
      '¡Esa es difícil! Mientras el universo decide, ¿qué tal un snack con proteína para pensar mejor?',
      '¡Buena pregunta! Mi respuesta oficial incluye proteína, agua y una sonrisita holográfica. ¿Ya tomaste agua hoy?',
      'Esquivo, desvío, pero siempre caigo en el mismo lugar: ¡tu salud! ¿Cómo va la proteína?',
      'Mmm, misterios de la vida... Lo que no es misterio es que tu cuerpo ama la proteína. ¿Qué comiste hoy?',
    ],
  },
};

function langOf(lang) {
  return PHRASES[lang] ? lang : 'en';
}

/**
 * Calorie balance for the day (Ilia Gagloev's suggestion, 2026-12-27):
 * protein can pass 100% — too many eggs, say — while calories keep adding
 * up. Returns remaining/over kcal, % of goal and a status the screen and
 * Mimi use to warn gently: 'over' | 'near' (>=85% of kcal goal) |
 * 'protein-done' (protein goal hit, calories still fine) | 'ok' | 'no-goal'.
 */
export function calorieBalance(state = {}) {
  const kcalToday = Math.round(Number(state?.kcalToday) || 0);
  const kcalGoal = Math.round(Number(state?.kcalGoal) || 0);
  const proteinToday = Number(state?.proteinToday) || 0;
  const proteinGoal = Number(state?.proteinGoal) || 0;
  if (kcalGoal <= 0) return { kcalToday, kcalGoal, remaining: null, over: 0, pct: null, status: 'no-goal' };
  const remaining = kcalGoal - kcalToday;
  const pct = Math.round((kcalToday / kcalGoal) * 100);
  const status = remaining < 0 ? 'over'
    : pct >= 85 ? 'near'
    : proteinGoal > 0 && proteinToday >= proteinGoal ? 'protein-done'
    : 'ok';
  return { kcalToday, kcalGoal, remaining, over: Math.max(0, -remaining), pct, status };
}

const CALORIE_NOTE = {
  en: {
    over: (b) => `Calorie counter: ${b.kcalToday} of ${b.kcalGoal} kcal — ${b.over} kcal over today's goal, so go light from here. Protein past 100% still adds calories!`,
    near: (b) => `Calorie counter: ${b.kcalToday} of ${b.kcalGoal} kcal — only ${b.remaining} kcal left today, choose the next bites with care.`,
    done: (b) => `Calorie counter: ${b.kcalToday} of ${b.kcalGoal} kcal, ${b.remaining} kcal left — protein goal is done, so extra bites only add calories now.`,
  },
  pt: {
    over: (b) => `Contador de calorias: ${b.kcalToday} de ${b.kcalGoal} kcal — ${b.over} kcal acima da meta de hoje, então vai de leve daqui pra frente. Proteína acima de 100% continua somando caloria!`,
    near: (b) => `Contador de calorias: ${b.kcalToday} de ${b.kcalGoal} kcal — só faltam ${b.remaining} kcal hoje, escolhe as próximas mordidas com carinho.`,
    done: (b) => `Contador de calorias: ${b.kcalToday} de ${b.kcalGoal} kcal, faltam ${b.remaining} kcal — a meta de proteína já foi, então mordida extra agora só soma caloria.`,
  },
  es: {
    over: (b) => `Contador de calorías: ${b.kcalToday} de ${b.kcalGoal} kcal — ${b.over} kcal por encima de la meta de hoy, así que ve ligero desde aquí. ¡La proteína por encima del 100% sigue sumando calorías!`,
    near: (b) => `Contador de calorías: ${b.kcalToday} de ${b.kcalGoal} kcal — solo quedan ${b.remaining} kcal hoy, elige los próximos bocados con cuidado.`,
    done: (b) => `Contador de calorías: ${b.kcalToday} de ${b.kcalGoal} kcal, quedan ${b.remaining} kcal — la meta de proteína ya está, así que un bocado extra ahora solo suma calorías.`,
  },
};

function pick(phrases, replyCount) {
  const i = ((replyCount ?? 0) % phrases.length + phrases.length) % phrases.length;
  return phrases[i];
}

/**
 * Adds Mimi's ending to the text: Xg left for the goal (gentle ear-pull)
 * or congratulations if the goal is already hit. state.replyCount rotates phrases.
 */
export function finishReply(text, state = {}, lang = 'en') {
  const p = PHRASES[langOf(lang)];
  const goal = Number(state?.proteinGoal) || 0;
  const today = Number(state?.proteinToday) || 0;
  let ending;
  if (goal > 0 && today >= goal) {
    ending = pick(p.congrats, state?.replyCount)();
  } else if (goal > 0) {
    ending = pick(p.missing, state?.replyCount)(Math.ceil(goal - today));
  } else {
    ending = pick(p.noGoal, state?.replyCount)();
  }
  const balance = calorieBalance(state);
  const note = balance.status === 'over' ? CALORIE_NOTE[langOf(lang)].over(balance)
    : balance.status === 'near' ? CALORIE_NOTE[langOf(lang)].near(balance)
    : balance.status === 'protein-done' ? CALORIE_NOTE[langOf(lang)].done(balance)
    : '';
  const base = String(text ?? '').trim();
  const withEnding = !base ? ending : `${base}${/[.!?…]$/.test(base) ? '' : '.'} ${ending}`;
  return note ? `${withEnding} ${note}` : withEnding;
}

// ---------------------------------------------------------------------------
// Conversation: logging, questions about the day, and humor
// ---------------------------------------------------------------------------

const fmt = (n, lang) => {
  const s = String(round1(Number(n) || 0));
  return lang === 'en' ? s : s.replace('.', ',');
};
const fmtInt = (n) => String(Math.round(Number(n) || 0));

const STOCK_VERB = /\b(bought|buy|purchased|comprei|compramos|adquiri|adquirimos|compre|compraron)\b|\b(stored|put|saved|guardei|coloquei|pus|botei|guarde)\b[^.]*\b(stock|pantry|estoque|despensa)\b/;
const LOG_VERB = /\b(ate|eat|eating|drank|drink|drinking|had|devoured|log|record|add|comi|comemos|bebi|bebemos|tomei|tomamos|mandei|devorei|almocei|jantei|lanchei|ingeri|consumi|comendo|bebendo|registra|anota|adiciona|comio|bebio|tome|almorce|cene)\b/;
const QUESTION_WORD = /^(how|what|when|where|who|why|which|can|should|do|does|is|quant[ao]s?|qual|quais|como|quando|onde|quem|por ?que|o que|posso|devo|preciso|da pra|tem como|cuant[ao]s?|cual|que|cuando|donde|quien|puedo|debo)\b/;

// Unknown food name: strip verbs, quantities and filler words.
const UNKNOWN_STOP = new Set([
  'i', 'ate', 'eat', 'drank', 'drink', 'had', 'bought', 'buy', 'log', 'record', 'add',
  'the', 'a', 'an', 'some', 'of', 'my', 'me', 'today', 'yesterday', 'now', 'just',
  'comi', 'comemos', 'bebi', 'bebemos', 'tomei', 'tomamos', 'mandei', 'devorei',
  'almocei', 'jantei', 'lanchei', 'ingeri', 'consumi', 'comprei', 'compramos',
  'registra', 'anota', 'adiciona', 'de', 'do', 'da', 'dos', 'das', 'um', 'uma',
  'uns', 'umas', 'o', 'a', 'os', 'as', 'muito', 'pouco', 'bem', 'mal', 'hoje',
  'ontem', 'agora', 'cedo', 'tarde', 'noite', 'tudo', 'nada', 'isso', 'aquilo',
  'fora', 'casa', 'rua', 'restaurante', 'trabalho', 'escola', 'academia',
  'kg', 'quilo', 'quilos', 'grama', 'gramas', 'g', 'grams', 'gram', 'oz', 'lb',
  'ml', 'litro', 'litros', 'liter', 'liters', 'copo', 'copos', 'glass', 'cup',
  'colher', 'colheres', 'tablespoon', 'teaspoon', 'xicara', 'xicaras',
  'prato', 'pratos', 'plate', 'fatia', 'fatias', 'slice', 'slices',
  'unidade', 'unidades', 'piece', 'serving', 'duzia', 'dozen', 'metade', 'half',
  'meio', 'meia', 'demais', 'and', 'e', 'y',
]);

function unknownFoodName(segment) {
  const words = segment.split(' ').filter(
    (w) => w && !UNKNOWN_STOP.has(w) && !/^\d/.test(w) && !(w in WORD_NUMBERS),
  );
  const name = words.join(' ').trim();
  return name.length >= 3 ? name : null;
}

function hasExplicitQuantity(segment, match) {
  if (/\d/.test(segment)) return true;
  if (new RegExp(String.raw`\b${MEASURE_SRC}\b`).test(segment)) return true;
  if (/\b(dozen|duzia|docena|metade|mitad)\b/.test(segment)) return true;
  if (match) {
    const startCount = new RegExp(
      String.raw`^${NUM_SRC}\s+(?:of\s+|de\s+)?(?:a\s+|an\s+)?${escapeRegExp(match.alias)}(?=$|[^a-z0-9])`,
    );
    if (startCount.test(segment)) return true;
  }
  return false;
}

// Splits "I ate X and bought Y" and also "I ate rice and beans" (inherits the verb).
function splitSegments(t) {
  const byVerb = t.split(
    /\s+(?:and|e|y)\s+(?=(?:i\s+)?(?:ate|eat|drank|drink|had|bought|buy|comi|comemos|bebi|bebemos|tomei|tomamos|mandei|devorei|almocei|jantei|lanchei|comprei|compramos|adquiri|compre)\b)/,
  );
  const segments = [];
  for (const part of byVerb) {
    // A dish whose own name contains the conjunction ("mac and cheese",
    // "rice and beans", "arroz e feijão") is one food, not two.
    const whole = findFoodMatch(part);
    const firstPiece = part.split(/\s+(?:and|e|y)\s+/)[0];
    if (whole && !findFoodMatch(firstPiece) && new RegExp(`\\s+(?:and|e|y)\\s+`).test(whole.alias)) { segments.push(part); continue; }
    const pieces = part.split(/\s+(?:and|e|y)\s+/);
    if (pieces.length < 2) {
      segments.push(part);
      continue;
    }
    const splittable = pieces.slice(1).every((piece) => findFoodMatch(piece));
    if (splittable && (findFoodMatch(pieces[0]) || LOG_VERB.test(pieces[0]) || STOCK_VERB.test(pieces[0]))) {
      segments.push(...pieces);
    } else {
      segments.push(part);
    }
  }
  return segments.map((s) => s.trim()).filter(Boolean);
}

const SAY = {
  en: {
    unknownStock: (g, name) => `Saved to your stock: ${g}g of ${name}. I don't have that one in my database yet, but it's noted so we can fill in the protein!`,
    unknownLog: (g, name) => `Logged: ${g}g of ${name}. I don't have that one in my database yet, but it's noted so we can fill in the protein!`,
    water: (ml) => `Water logged: ${ml}ml. Hydration on track is half the battle!`,
    waterProgress: (now, goal) => ` That puts you at ${now}ml of ${goal}ml today.`,
    stock: (amount, name, protein) => `Saved to your stock: ${amount} of ${name} — ${protein}g of protein in total for you to use later.`,
    log: (amount, name, protein, kcal) => `Logged: ${amount} of ${name} — ${protein}g of protein and ${kcal} kcal in your diary.`,
    totalBatch: (protein) => `Total for this round: ${protein}g of protein.`,
    watchSwap: (alt) => `That one goes in my "watch" category 💛 — no judgment, it happens! Next time, ${alt} gives you the same joy with a lighter heart.`,
    healthyPraise: [
      () => 'And that one is in my healthy category 💚, great pick!',
      () => 'Healthy category, my heart approves 💚!',
      () => 'That is a healthy category pick 💚, keep it up!',
    ],
  },
  pt: {
    unknownStock: (g, name) => `Guardado no estoque: ${g}g de ${name}. Essa eu ainda não tenho no meu banco, mas já deixo anotado pra completar a proteína!`,
    unknownLog: (g, name) => `Registrado: ${g}g de ${name}. Essa eu ainda não tenho no meu banco, mas já deixo anotado pra completar a proteína!`,
    water: (ml) => `Água registrada: ${ml}ml. Hidratação em dia é meio caminho andado!`,
    waterProgress: (now, goal) => ` Você vai pra ${now}ml de ${goal}ml hoje.`,
    stock: (amount, name, protein) => `Guardado no estoque: ${amount} de ${name} — ${protein}g de proteína no total pra você usar depois.`,
    log: (amount, name, protein, kcal) => `Registrado: ${amount} de ${name} — ${protein}g de proteína e ${kcal} kcal no seu diário.`,
    totalBatch: (protein) => `Total dessa leva: ${protein}g de proteína.`,
    watchSwap: (alt) => `Esse entra na minha categoria "atenção" 💛 — sem julgamento, acontece! Da próxima, ${alt} te dá a mesma alegria com o coração mais leve.`,
    healthyPraise: [
      () => 'E esse é da minha categoria saudável 💚, ótima escolha!',
      () => 'Categoria saudável, meu coração aprova 💚!',
      () => 'Escolha da categoria saudável 💚, continua assim!',
    ],
  },
  es: {
    unknownStock: (g, name) => `Guardado en tu despensa: ${g}g de ${name}. Ese todavía no lo tengo en mi base, ¡pero queda anotado para completar la proteína!`,
    unknownLog: (g, name) => `Registrado: ${g}g de ${name}. Ese todavía no lo tengo en mi base, ¡pero queda anotado para completar la proteína!`,
    water: (ml) => `Agua registrada: ${ml}ml. ¡La hidratación al día es medio camino!`,
    waterProgress: (now, goal) => ` Vas en ${now}ml de ${goal}ml hoy.`,
    stock: (amount, name, protein) => `Guardado en tu despensa: ${amount} de ${name} — ${protein}g de proteína en total para usar después.`,
    log: (amount, name, protein, kcal) => `Registrado: ${amount} de ${name} — ${protein}g de proteína y ${kcal} kcal en tu diario.`,
    totalBatch: (protein) => `Total de esta ronda: ${protein}g de proteína.`,
    watchSwap: (alt) => `Ese entra en mi categoría "atención" 💛 — sin juzgar, ¡pasa! La próxima, ${alt} te da la misma alegría con el corazón más ligero.`,
    healthyPraise: [
      () => '¡Y ese es de mi categoría saludable 💚, gran elección!',
      () => '¡Categoría saludable, mi corazón aprueba 💚!',
      () => '¡Elección de la categoría saludable 💚, sigue así!',
    ],
  },
};

function processSegment(segment, inheritedType, state, lang) {
  const say = SAY[lang];
  const isStock = STOCK_VERB.test(segment);
  const isLog = LOG_VERB.test(segment);
  const match = findFoodMatch(segment);
  let type = isStock ? 'stock' : isLog ? 'log' : null;
  if (!type && match && inheritedType) type = inheritedType;
  if (!type && match && hasExplicitQuantity(segment, match)) type = 'log';
  if (!type) return null;

  if (!match) {
    // Unknown food still gets logged; protein is filled in later.
    const name = unknownFoodName(segment);
    if (!name) return null;
    const grams = round1(parseQuantity(segment, null));
    const action = { type, name, grams, protein: 0, kcal: 0, health: null, alternative: null };
    const sentence = type === 'stock'
      ? say.unknownStock(fmt(grams, lang), name)
      : say.unknownLog(fmt(grams, lang), name);
    return { action, sentence, type };
  }

  const est = estimateWithFood(segment, undefined);
  const amount = est.food.liquid ? `${fmt(est.grams, lang)}ml` : `${fmt(est.grams, lang)}g`;

  if (type === 'log' && est.food.name === 'water') {
    const ml = Math.round(est.grams);
    let sentence = say.water(ml);
    if (state.waterGoal > 0) {
      sentence += say.waterProgress(fmtInt(state.waterToday + ml), fmtInt(state.waterGoal));
    }
    return { action: { type: 'water', ml }, sentence, type: 'log' };
  }

  const health = foodHealth(est.food);
  const action = {
    type, name: est.name, grams: est.grams, protein: est.protein, kcal: est.kcal,
    health: health?.category ?? null,
    alternative: health?.alternative?.name ?? null,
  };
  let sentence = type === 'stock'
    ? say.stock(amount, est.name, fmt(est.protein, lang))
    : say.log(amount, est.name, fmt(est.protein, lang), fmtInt(est.kcal));
  // Health category with a gentle swap for 'watch' foods (never judging);
  // stock purchases just carry the category for the list badge.
  if (type === 'log' && health?.category === 'watch' && health.alternative) {
    sentence += ` ${say.watchSwap(health.alternative.name)}`;
  } else if (type === 'log' && health?.category === 'healthy') {
    sentence += ` ${pick(say.healthyPraise, state.replyCount)()}`;
  }
  return { action, sentence, type };
}

function suggestionReply(state, lang) {
  const missing = state.proteinGoal > 0 ? Math.ceil(state.proteinGoal - state.proteinToday) : 0;
  const stockNames = (state.stock ?? []).map((item) => item.name).filter(Boolean);
  const T = {
    en: {
      done: 'You already hit the goal, so go light: a fruit, a yogurt or a big glass of water to close the day nicely.',
      stock: (n) => `Use what you already have in stock: ${n} is a great pick right now. Simple prep and your protein climbs fast!`,
      lots: 'To close that big gap, go for grilled chicken breast, a loaded omelette or a whey shake: real protein, no fuss.',
      some: 'A 2-egg omelette, a Greek yogurt or a milk smoothie closes this final stretch beautifully.',
      little: 'Just a little left: a glass of milk, a yogurt or 1 boiled egg puts you right on goal.',
    },
    pt: {
      done: 'Você já bateu a meta, então vai de leve: uma fruta, um iogurte ou um copão de água pra fechar o dia bonito.',
      stock: (n) => `Usa o que você já tem no estoque: ${n} é uma ótima pedida agora. Um preparo simples e sua proteína sobe rapidinho!`,
      lots: 'Pra fechar esse tantão que falta, vai de peito de frango grelhado, omelete caprichado ou um whey: proteína de verdade, sem enrolação.',
      some: 'Um omelete de 2 ovos, um iogurte grego ou uma vitamina com leite resolve bonito essa reta final.',
      little: 'Pouquinho que falta: um copo de leite, um iogurte ou 1 ovo cozido já te coloca na meta.',
    },
    es: {
      done: 'Ya cumpliste la meta, así que ve ligero: una fruta, un yogur o un vaso grande de agua para cerrar bonito el día.',
      stock: (n) => `Usa lo que ya tienes en la despensa: ${n} es una gran opción ahora. ¡Preparación simple y tu proteína sube rapidito!`,
      lots: 'Para cerrar ese montón que falta, ve por pechuga de pollo a la plancha, una omelette cargada o un whey: proteína de verdad, sin vueltas.',
      some: 'Una omelette de 2 huevos, un yogur griego o un batido con leche resuelve bonito esta recta final.',
      little: 'Falta poquito: un vaso de leche, un yogur o 1 huevo cocido te pone en la meta.',
    },
  }[lang];
  let base;
  if (state.proteinGoal > 0 && missing <= 0) base = T.done;
  else if (stockNames.length > 0) base = T.stock(stockNames[0]);
  else if (missing > 40) base = T.lots;
  else if (missing > 20) base = T.some;
  else base = T.little;
  return finishReply(base, state, lang);
}

/**
 * Talk to Mimi.
 * state: { proteinToday, proteinGoal, kcalToday, waterToday, waterGoal,
 *          stock: [{ name, protein }], replyCount }
 * lang: 'en' (default, main language) | 'pt' | 'es' — reply language.
 * Returns { reply, actions } — actions for the screen to apply:
 * { type:'log'|'stock', name, grams, protein, kcal } | { type:'water', ml } | { type:'undo' }
 * Every reply ends with finishReply (ear-pull or congratulations).
 */
export function mimiReply(text, state = {}, lang = 'en') {
  lang = langOf(lang);
  const s = {
    proteinToday: Number(state?.proteinToday) || 0,
    proteinGoal: Number(state?.proteinGoal) || 0,
    kcalToday: Number(state?.kcalToday) || 0,
    kcalGoal: Number(state?.kcalGoal) || 0,
    waterToday: Number(state?.waterToday) || 0,
    waterGoal: Number(state?.waterGoal) || 0,
    stock: Array.isArray(state?.stock) ? state.stock : [],
    replyCount: state?.replyCount ?? 0,
  };
  const original = String(text ?? '');
  const t = normalize(original);
  const done = (reply, actions = []) => ({ reply, actions });
  const fin = (base) => finishReply(base, s, lang);
  const T = {
    en: {
      empty: 'Hi! Tell me what you ate or drank and I will log it right away.',
      undo: 'Done, I undid the last entry. No drama, we adjust and move on!',
      unknownContent: "I don't have that one in my food database yet, but tell me what you eat and I will log it and fill in the protein!",
      content: (amount, name, protein, kcal) => `${amount} of ${name} has about ${protein}g of protein and ${kcal} kcal. Just don't stop at the question: eat it and tell me!`,
      healthHealthy: (name) => `${name} is in my healthy category 💚 — natural food, a great everyday base!`,
      healthWatch: (name, alt) => `${name} goes in my "watch" category 💛 — fine now and then, just not the everyday base. A lighter swap: ${alt}.`,
      waterQ: (now, goal, missing) => goal > 0
        ? `You have had ${now}ml of water today, out of a ${goal}ml goal${missing > 0 ? ` — ${missing}ml to go` : ' — water goal hit too, amazing'}.`
        : `You have had ${now}ml of water today.`,
      stockEmpty: 'Your stock is empty for now. When you buy chicken, eggs or milk, tell me "I bought..." and I will keep it here for you!',
      stockList: (items, total) => `In your stock you have: ${items}. All together, that is ${total}g of protein waiting to become a meal!`,
      stockItem: (name, protein) => `${name} (${protein}g of protein)`,
      goalQ: (today, goal, pct, kcal, kcalLeft) => goal > 0
        ? `Today you have logged ${today}g of protein out of a ${goal}g goal (${pct}%) and ${kcal} kcal${kcalLeft != null ? (kcalLeft >= 0 ? ` — ${kcalLeft} kcal left today` : ` — ${-kcalLeft} kcal over today's goal`) : ''}.`
        : `Today you have logged ${today}g of protein and ${kcal} kcal.`,
      negation: 'Got it, nothing logged then! No rush: when you eat, tell me and I will note it right away.',
      future: 'Deal! When you actually eat, let me know and I will log it and fill my little heart right away.',
      hello: "Hi! I'm Mimi, your little protein heart! Tell me what you ate or drank and I will log it right away.",
      thanks: "Anytime! That's what I'm here for: logging, adding up and gently pulling your ear.",
      who: "I'm Mimi, a little neon-green glass heart that fills up as your protein for the day rises. Cute and focused!",
      howAreYou: "I'm great, shining in neon green and blinking nonstop! And you, have you taken care of your protein today?",
    },
    pt: {
      empty: 'Oi! Me conta o que você comeu ou bebeu que eu registro na hora.',
      undo: 'Pronto, desfiz o último registro. Sem drama, a gente ajusta e segue!',
      unknownContent: 'Essa eu ainda não tenho no meu banco de alimentos, mas me fala o que você comer que eu registro e completo a proteína!',
      content: (amount, name, protein, kcal) => `${amount} de ${name} tem cerca de ${protein}g de proteína e ${kcal} kcal. Só não vale ficar só na pergunta, hein: come e me conta!`,
      healthHealthy: (name) => `${name} é da minha categoria saudável 💚 — comida de verdade, ótima base do dia a dia!`,
      healthWatch: (name, alt) => `${name} entra na minha categoria "atenção" 💛 — de vez em quando tudo bem, só não é base do dia a dia. Uma troca mais leve: ${alt}.`,
      waterQ: (now, goal, missing) => goal > 0
        ? `Você já bebeu ${now}ml de água hoje, de uma meta de ${goal}ml${missing > 0 ? ` — faltam ${missing}ml` : ' — meta de água batida também, arrasou'}.`
        : `Você já bebeu ${now}ml de água hoje.`,
      stockEmpty: 'Seu estoque tá vazio por enquanto. Quando comprar frango, ovos ou leite, me fala "comprei..." que eu guardo aqui pra você!',
      stockList: (items, total) => `No seu estoque tem: ${items}. Somando tudo, são ${total}g de proteína esperando pra virar refeição!`,
      stockItem: (name, protein) => `${name} (${protein}g de proteína)`,
      goalQ: (today, goal, pct, kcal, kcalLeft) => goal > 0
        ? `Hoje você já registrou ${today}g de proteína de uma meta de ${goal}g (${pct}%) e ${kcal} kcal${kcalLeft != null ? (kcalLeft >= 0 ? ` — faltam ${kcalLeft} kcal hoje` : ` — ${-kcalLeft} kcal acima da meta de hoje`) : ''}.`
        : `Hoje você já registrou ${today}g de proteína e ${kcal} kcal.`,
      negation: 'Entendi, nada registrado então! Sem pressa: quando comer, me conta que eu anoto na hora.',
      future: 'Combinado! Quando comer de verdade, me avisa que eu registro e encho meu coraçãozinho na hora.',
      hello: 'Olá! Eu sou a Mimi, seu coraçãozinho de proteína! Me conta o que você comeu ou bebeu que eu registro na hora.',
      thanks: 'Imagina! Tô aqui pra isso: registrar, somar e puxar sua orelha com carinho.',
      who: 'Eu sou a Mimi, um coraçãozinho de vidro verde neon que enche conforme sua proteína do dia sobe. Fofa e focada!',
      howAreYou: 'Tô ótima, brilhando em verde neon e piscando sem parar! E você, já cuidou da proteína hoje?',
    },
    es: {
      empty: '¡Hola! Cuéntame lo que comiste o tomaste y lo registro al instante.',
      undo: 'Listo, deshice el último registro. Sin drama, ajustamos y seguimos.',
      unknownContent: 'Ese todavía no lo tengo en mi base de alimentos, pero cuéntame lo que comes y lo registro y completo la proteína.',
      content: (amount, name, protein, kcal) => `${amount} de ${name} tiene cerca de ${protein}g de proteína y ${kcal} kcal. No te quedes solo en la pregunta: ¡cómelo y cuéntame!`,
      healthHealthy: (name) => `${name} es de mi categoría saludable 💚 — comida de verdad, ¡gran base del día a día!`,
      healthWatch: (name, alt) => `${name} entra en mi categoría "atención" 💛 — de vez en cuando está bien, solo no es base del día a día. Un cambio más ligero: ${alt}.`,
      waterQ: (now, goal, missing) => goal > 0
        ? `Ya tomaste ${now}ml de agua hoy, de una meta de ${goal}ml${missing > 0 ? ` — faltan ${missing}ml` : ' — meta de agua cumplida también, increíble'}.`
        : `Ya tomaste ${now}ml de agua hoy.`,
      stockEmpty: 'Tu despensa está vacía por ahora. Cuando compres pollo, huevos o leche, dime "compré..." y lo guardo aquí para ti.',
      stockList: (items, total) => `En tu despensa tienes: ${items}. Sumando todo, son ${total}g de proteína esperando volverse comida.`,
      stockItem: (name, protein) => `${name} (${protein}g de proteína)`,
      goalQ: (today, goal, pct, kcal, kcalLeft) => goal > 0
        ? `Hoy ya registraste ${today}g de proteína de una meta de ${goal}g (${pct}%) y ${kcal} kcal${kcalLeft != null ? (kcalLeft >= 0 ? ` — quedan ${kcalLeft} kcal hoy` : ` — ${-kcalLeft} kcal por encima de la meta de hoy`) : ''}.`
        : `Hoy ya registraste ${today}g de proteína y ${kcal} kcal.`,
      negation: 'Entendido, nada registrado entonces. Sin prisa: cuando comas, cuéntame y lo anoto al instante.',
      future: '¡Trato hecho! Cuando comas de verdad, avísame y lo registro y lleno mi corazoncito al instante.',
      hello: '¡Hola! Soy Mimi, tu corazoncito de proteína. Cuéntame lo que comiste o tomaste y lo registro al instante.',
      thanks: '¡Para eso estoy: registrar, sumar y tirarte de la oreja con cariño!',
      who: 'Soy Mimi, un corazoncito de vidrio verde neón que se llena conforme sube tu proteína del día. ¡Tierna y enfocada!',
      howAreYou: '¡Estoy genial, brillando en verde neón y parpadeando sin parar! ¿Y tú, ya cuidaste tu proteína hoy?',
    },
  }[lang];

  if (!t) return done(fin(T.empty));

  const isQuestion = original.includes('?') || QUESTION_WORD.test(t);

  // Undo (but "can I undo?" is a question, not a command)
  if (!/\b(nao|no|dont|do not) (desfaz|desfazer|apaga|remove|cancela|undo|delete|remove)\b/.test(t) &&
      !(/^(posso|como|da pra|can|how|puedo)\b/.test(t) && isQuestion) &&
      (/\b(undo|desfaz|desfazer|desfaca|deshacer|deshaz)\b/.test(t) ||
       /\b(delete|remove|cancel|apaga|exclui|tira|borra|elimina)\b[^.]*\b(last|ultimo|isso|esse registro|that|eso)\b/.test(t))) {
    return done(fin(T.undo), [{ type: 'undo' }]);
  }

  // Health question: "is soda healthy?" / "refrigerante é saudável?" — does not log
  if (isQuestion && /\b(healthy|saudavel|saludable)\b/.test(t)) {
    const food = findFood(t);
    if (!food) return done(fin(T.unknownContent));
    const health = foodHealth(food);
    if (health?.category === 'watch' && health.alternative) {
      return done(fin(T.healthWatch(food.name, health.alternative.name)));
    }
    return done(fin(T.healthHealthy(food.name)));
  }

  // Content question: "how much protein is in a glass of milk?" — does not log
  const asksProteinContent =
    (/\bhow much protein\b/.test(t)) ||
    (/\bquant[ao]s?\s+(?:de\s+)?proteinas?\b/.test(t) && /\b(tem|possui|contem)\b/.test(t)) ||
    (/\bcuant[ao]s?\s+(?:de\s+)?proteinas?\b/.test(t) && /\b(tiene|contiene)\b/.test(t)) ||
    /\bproteinas?\s+(tem|tiene)\b/.test(t) ||
    /\bprotein\s+(is\s+)?in\b/.test(t);
  const asksKcalContent =
    (/\bhow many (calories|kcal)\b/.test(t) && !/\b(today|so far|left)\b/.test(t)) ||
    (/\bquant[ao]s?\s+(?:de\s+)?(calorias|kcal)\b/.test(t) && /\b(tem|possui|contem)\b/.test(t)) ||
    /\b(calorias|kcal)\s+(tem|tiene)\b/.test(t);
  if (asksProteinContent || asksKcalContent) {
    const est = estimateWithFood(t, undefined);
    if (!est) return done(fin(T.unknownContent));
    const amount = est.food.liquid ? `${fmt(est.grams, lang)}ml` : `${fmt(est.grams, lang)}g`;
    return done(fin(T.content(amount, est.name, fmt(est.protein, lang), fmtInt(est.kcal))));
  }

  // Water question
  if ((isQuestion || /^(how|quanto|quantos|quantas|qual|cuanto|cuanta)\b/.test(t) || /\b(falta|meta|goal|left)\b/.test(t)) &&
      /\b(water|agua)\b/.test(t) &&
      /\b(how|quanto|quantos|quantas|cuanto|cuanta|falta|meta|goal|left|ja bebi|bebi hoje|drank|have i had)\b/.test(t) &&
      !LOG_VERB.test(t.replace(/\b(ja bebi|already drank|have i had)\b/g, ''))) {
    const missingMl = s.waterGoal > 0 ? Math.max(0, Math.round(s.waterGoal - s.waterToday)) : 0;
    return done(fin(T.waterQ(fmtInt(s.waterToday), s.waterGoal > 0 ? fmtInt(s.waterGoal) : 0, missingMl)));
  }

  // Stock question
  if (/\b(stock|pantry|fridge|estoque|geladeira|despensa|nevera)\b/.test(t) &&
      (isQuestion || /\b(what do i have|o que (tenho|tem)|que tengo)\b/.test(t) || /^(what|o que|quanto|qual|quais|que|cuanto)\b/.test(t))) {
    if (s.stock.length === 0) return done(fin(T.stockEmpty));
    const items = s.stock.map((item) => T.stockItem(item.name, fmt(item.protein, lang))).join(', ');
    const total = s.stock.reduce((sum, item) => sum + (Number(item.protein) || 0), 0);
    return done(fin(T.stockList(items, fmt(total, lang))));
  }

  // Goal / progress / calories question
  const asksGoal = (/\b(meta|goal)\b/.test(t) && isQuestion) || /\bhow much (is )?left\b/.test(t) ||
    /\bquanto falta\b/.test(t) || /\bcuanto falta\b/.test(t) || /\bfaltam quant/.test(t) ||
    /\b(my progress|meu progresso|mi progreso)\b/.test(t) ||
    /\bhow much protein (have i|did i)\b/.test(t) ||
    /\bquant[ao]s?\s+proteinas?\s+ja\b/.test(t) || /\bja comi de proteina\b/.test(t);
  const asksKcalToday = (/\bhow many (calories|kcal)\b/.test(t) && /\b(today|so far)\b/.test(t)) ||
    (/\bquant[ao]s?\s+(?:de\s+)?(calorias|kcal)\b/.test(t) && /\b(hoje|ja)\b/.test(t));
  if (asksGoal || asksKcalToday) {
    const pct = s.proteinGoal > 0 ? Math.min(100, Math.round((s.proteinToday / s.proteinGoal) * 100)) : 0;
    return done(fin(T.goalQ(fmt(s.proteinToday, lang), s.proteinGoal > 0 ? fmt(s.proteinGoal, lang) : 0, pct, fmtInt(s.kcalToday), calorieBalance(s).remaining)));
  }

  // What to eat / suggestion
  if ((/\bwhat (should|can|do) i eat\b/.test(t) || /\bwhat to eat\b/.test(t) ||
      /\bo que (posso|devo|vou) comer\b/.test(t) || /\bo que como agora\b/.test(t) ||
      /\bque (puedo|debo) comer\b/.test(t) ||
      /\b(suggest|suggestion|me sugere|sugestao|ideia de (lanche|refeicao|comida)|sugerencia)\b/.test(t) ||
      /\b(hungry|com fome|con hambre)\b/.test(t)) &&
      !/\b(ate|drank|bought|comi|bebi|tomei|mandei|comprei)\b/.test(t)) {
    return done(suggestionReply(s, lang));
  }

  // Negation and future do not log
  if ((/\b(didn|did not|haven|hasn|not yet|never|nao|nunca|jamais|ainda nao|todavia no|aun no)\b[^.]*\b(ate|eat|drank|drink|bought|comi|bebi|tomei|comprei|mandei|almocei|jantei|comio|bebio)\b/.test(t)) &&
      !/\b(but|mas|pero) (i )?(ate|drank|bought|comi|bebi|tomei|comprei)\b/.test(t)) {
    return done(fin(T.negation));
  }
  if (/\b(will|going to|want to|plan to|thinking of|vou|quero|pretendo|planejo|pensando em|depois eu|voy a|quiero|pienso)\s+(eat|drink|buy|comer|beber|tomar|comprar|almocar|jantar)\b/.test(t) ||
      /\b(if i|se eu|si yo)\s+(eat|drink|comer|beber|tomar)\b/.test(t)) {
    return done(fin(T.future));
  }

  // Logging: one or more commands ("I ate X and bought Y")
  const actions = [];
  const sentences = [];
  let inheritedType = null;
  let proteinAdded = 0;
  for (const segment of splitSegments(t)) {
    const result = processSegment(segment, inheritedType, s, lang);
    if (!result) continue;
    inheritedType = result.type;
    actions.push(result.action);
    sentences.push(result.sentence);
    if (result.action.type === 'log') proteinAdded += result.action.protein;
  }
  if (actions.length > 0) {
    const logs = actions.filter((a) => a.type === 'log');
    if (logs.length > 1) sentences.push(SAY[lang].totalBatch(fmt(proteinAdded, lang)));
    const kcalAdded = logs.reduce((sum, a) => sum + (a.kcal || 0), 0);
    const effective = { ...s, proteinToday: s.proteinToday + proteinAdded, kcalToday: s.kcalToday + kcalAdded };
    return done(finishReply(sentences.join(' '), effective, lang), actions);
  }

  // Small talk and any other question: humor steering back to health
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|oi|ola|e ai|bom dia|boa tarde|boa noite|hola|buenos dias|buenas tardes|buenas noches)\b/.test(t)) {
    return done(fin(T.hello));
  }
  if (/\b(thank|thanks|obrigad[oa]|valeu|gracias)\b/.test(t)) {
    return done(fin(T.thanks));
  }
  if (/\b(who are you|your name|quem e voce|seu nome|quien eres|tu nombre)\b/.test(t)) {
    return done(fin(T.who));
  }
  if (/\b(how are you|como voce (esta|ta)|tudo bem|como estas|que tal)\b/.test(t)) {
    return done(fin(T.howAreYou));
  }
  return done(fin(pick(PHRASES[lang].humor, s.replyCount)));
}
