// Tests for Mimi's brain: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FOODS } from '../src/foods.js';
import {
  normalize,
  findFood,
  parseQuantity,
  estimateFood,
  calcGoals,
  finishReply,
  mimiReply,
} from '../src/mimi.js';

const state = (overrides = {}) => ({
  proteinToday: 0,
  proteinGoal: 160,
  kcalToday: 0,
  waterToday: 0,
  waterGoal: 2800,
  stock: [],
  replyCount: 0,
  ...overrides,
});

const approx = (actual, expected, tolerance = 0.6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ~${expected}, got ${actual}`);

test('food database is large (200+ items), English-named and well formed', () => {
  assert.ok(FOODS.length >= 200, `only ${FOODS.length} items`);
  for (const food of FOODS) {
    assert.equal(typeof food.name, 'string');
    assert.ok(Array.isArray(food.aliases) && food.aliases.length > 0, food.name);
    assert.ok(food.proteinPer100 >= 0, food.name);
    assert.ok(food.kcalPer100 >= 0, food.name);
    assert.ok(food.unitGrams > 0, food.name);
    assert.equal(typeof food.unitName, 'string');
  }
});

test('normalize strips accents, case and punctuation', () => {
  assert.equal(normalize('Protein, AÇAÍ! 1,5 kg'), 'protein acai 1.5 kg');
});

test('findFood matches the longest alias, in English and Portuguese', () => {
  assert.equal(findFood('a coffee with milk').name, 'coffee with milk');
  assert.equal(findFood('I ate cheese bread').name, 'cheese bread');
  assert.equal(findFood('150g of chicken breast').name, 'chicken breast');
  assert.equal(findFood('banana smoothie').name, 'banana smoothie');
  assert.equal(findFood('um café com leite').name, 'coffee with milk');
  assert.equal(findFood('comi pão de queijo').name, 'cheese bread');
  assert.equal(findFood('xyzabc'), null);
});

test('parseQuantity understands ways of talking (EN/PT, oz/lb)', () => {
  const chicken = findFood('chicken');
  const rice = findFood('rice');
  const banana = findFood('banana');
  assert.equal(parseQuantity('half a kilo of chicken', chicken), 500);
  assert.equal(parseQuantity('1.5 kg of chicken', chicken), 1500);
  approx(parseQuantity('6 oz of chicken', chicken), 170.1, 0.2);
  approx(parseQuantity('1 lb of chicken', chicken), 453.6, 0.2);
  assert.equal(parseQuantity('3 tablespoons of rice', rice), 45);
  assert.equal(parseQuantity('half a banana', banana), 60);
  assert.equal(parseQuantity('a dozen eggs', findFood('eggs')), 600);
  assert.equal(parseQuantity('meio quilo de frango', chicken), 500);
  assert.equal(parseQuantity('3 colheres de arroz', rice), 45);
  assert.equal(parseQuantity('uma dúzia de ovos', findFood('ovos')), 600);
});

test('"I ate 2 scrambled eggs" logs to the diary (English reply)', () => {
  const { reply, actions } = mimiReply('I ate 2 scrambled eggs', state());
  assert.equal(actions.length, 1);
  assert.equal(actions[0].type, 'log');
  assert.equal(actions[0].name, 'scrambled egg');
  assert.equal(actions[0].grams, 100);
  approx(actions[0].protein, 11, 1);
  assert.match(reply, /Logged:/);
  assert.match(reply, /149g of protein/); // ear-pull already discounts the entry
});

test('"I drank a glass of milk" logs ~7g of protein', () => {
  const { actions } = mimiReply('I drank a glass of milk', state());
  assert.equal(actions.length, 1);
  assert.equal(actions[0].type, 'log');
  assert.equal(actions[0].grams, 200);
  approx(actions[0].protein, 7);
  approx(estimateFood('a glass of milk').protein, 7);
});

test('500ml of milk has ~17g of protein', () => {
  const { actions } = mimiReply('I drank 500 ml of milk', state());
  assert.equal(actions[0].type, 'log');
  assert.equal(actions[0].grams, 500);
  approx(actions[0].protein, 17);
});

test('150g of chicken breast has ~47g of protein', () => {
  const est = estimateFood('150g of chicken breast');
  assert.equal(est.grams, 150);
  approx(est.protein, 47, 1);
});

test('"I bought 1 kg of chicken" saves to stock', () => {
  const { reply, actions } = mimiReply('I bought 1 kg of chicken', state());
  assert.equal(actions.length, 1);
  assert.equal(actions[0].type, 'stock');
  assert.equal(actions[0].grams, 1000);
  approx(actions[0].protein, 270, 5);
  assert.match(reply, /stock/);
});

test('double command "I ate X and bought Y" makes two actions', () => {
  const { actions } = mimiReply('I ate 2 scrambled eggs and bought 1 kg of chicken', state());
  assert.equal(actions.length, 2);
  assert.equal(actions[0].type, 'log');
  assert.equal(actions[1].type, 'stock');
});

test('"I ate rice and beans" logs both', () => {
  const { actions } = mimiReply('I ate rice and beans', state());
  assert.equal(actions.length, 2);
  assert.deepEqual(actions.map((a) => a.name), ['rice', 'beans']);
});

test('"I drank 500 ml of water" counts water, not food', () => {
  const { actions } = mimiReply('I drank 500 ml of water', state());
  assert.deepEqual(actions, [{ type: 'water', ml: 500 }]);
  const glass = mimiReply('I drank a glass of water', state());
  assert.deepEqual(glass.actions, [{ type: 'water', ml: 200 }]);
});

test('question does not log: "how much protein is in a glass of milk?"', () => {
  const { reply, actions } = mimiReply('how much protein is in a glass of milk?', state());
  assert.deepEqual(actions, []);
  assert.match(reply, /6\.8g of protein/);
  assert.match(reply, /160g of protein/);
});

test('goal, water and stock questions answer without logging', () => {
  const s = state({
    proteinToday: 100,
    kcalToday: 1500,
    waterToday: 1000,
    stock: [{ name: 'chicken', protein: 270 }],
  });
  const goal = mimiReply('how much is left for my goal?', s);
  assert.deepEqual(goal.actions, []);
  assert.match(goal.reply, /100g of protein out of a 160g goal/);
  assert.match(goal.reply, /60g of protein/);

  const water = mimiReply('how much water have I had today?', s);
  assert.deepEqual(water.actions, []);
  assert.match(water.reply, /1000ml/);
  assert.match(water.reply, /1800ml to go/);

  const stock = mimiReply('what do I have in stock?', s);
  assert.deepEqual(stock.actions, []);
  assert.match(stock.reply, /chicken/);
});

test('negation and future do not log', () => {
  assert.deepEqual(mimiReply('I did not eat eggs today', state()).actions, []);
  assert.deepEqual(mimiReply("I haven't drank milk yet", state()).actions, []);
  assert.deepEqual(mimiReply('I will eat chicken later', state()).actions, []);
  assert.deepEqual(mimiReply('I want to buy eggs', state()).actions, []);
  assert.deepEqual(mimiReply('não comi ovo hoje', state()).actions, []);
});

test('"undo" makes an undo action', () => {
  assert.deepEqual(mimiReply('undo', state()).actions, [{ type: 'undo' }]);
  assert.deepEqual(mimiReply('delete the last entry', state()).actions, [{ type: 'undo' }]);
  assert.deepEqual(mimiReply('desfaz', state()).actions, [{ type: 'undo' }]);
});

test('Portuguese input logs the same, replies follow the chosen language', () => {
  const en = mimiReply('comi 2 ovos mexidos', state(), 'en');
  assert.equal(en.actions[0].name, 'scrambled egg');
  assert.match(en.reply, /Logged:/);
  const pt = mimiReply('comi 2 ovos mexidos', state(), 'pt');
  assert.equal(pt.actions[0].name, 'scrambled egg');
  assert.match(pt.reply, /Registrado:/);
  assert.match(pt.reply, /faltam 149g/);
  const es = mimiReply('comí 2 huevos revueltos', state(), 'es');
  assert.equal(es.actions[0].name, 'scrambled egg');
  assert.match(es.reply, /Registrado:/);
});

test('calcGoals: 80kg gym -> 160g of protein (English labels)', () => {
  const goals = calcGoals({
    weight: 80, height: 180, age: 30, sex: 'male', goal: 'gym', activity: 'moderate',
  });
  assert.equal(goals.proteinGoal, 160);
  assert.equal(goals.waterGoal, 2800);
  assert.equal(goals.bmi, 24.7);
  assert.equal(goals.healthyWeightMin, 59.9);
  assert.equal(goals.healthyWeightMax, 80.7);
  assert.equal(goals.kcalGoal, 2960);
});

test('calcGoals: factors by goal, height in meters, PT labels still work', () => {
  const base = { weight: 80, height: 1.8, age: 30, sex: 'female', activity: 'light' };
  assert.equal(calcGoals({ ...base, goal: 'muscle' }).proteinGoal, 176);
  assert.equal(calcGoals({ ...base, goal: 'weightloss' }).proteinGoal, 160);
  assert.equal(calcGoals({ ...base, goal: 'health' }).proteinGoal, 96);
  assert.equal(calcGoals({ weight: 80, height: 180, age: 30, sex: 'masculino', goal: 'academia', activity: 'moderado' }).proteinGoal, 160);
  assert.equal(calcGoals({ weight: 0, height: 180 }), null);
});

test('finishReply pulls the ear or congratulates, rotating phrases', () => {
  const missing = finishReply('Logged!', state({ proteinToday: 100, replyCount: 0 }));
  assert.match(missing, /60g of protein/);
  const other = finishReply('Logged!', state({ proteinToday: 100, replyCount: 1 }));
  assert.match(other, /60g of protein/);
  assert.notEqual(missing, other);

  const hit = finishReply('Logged!', state({ proteinToday: 160 }));
  assert.match(hit, /goal hit/i);
  assert.doesNotMatch(hit, /still need|left to/);
});

test('any other question: humor steering to protein, no logging', () => {
  const { reply, actions } = mimiReply('what is the meaning of life?', state());
  assert.deepEqual(actions, []);
  assert.ok(reply.length > 0);
  assert.match(reply, /160g of protein/);
});

test('unknown food still logs; estimateFood returns null', () => {
  assert.equal(estimateFood('astronaut food'), null);
  const { actions } = mimiReply('I ate astronaut food', state());
  assert.equal(actions.length, 1);
  assert.equal(actions[0].type, 'log');
  assert.equal(actions[0].name, 'astronaut food');
  assert.equal(actions[0].protein, 0);
});

test('every reply ends with an ear-pull or congratulations', () => {
  const phrases = [
    'hi', 'thanks', 'I ate 2 scrambled eggs', 'I drank 500 ml of water',
    'I bought 1 kg of chicken', 'undo', 'what should I eat now?', 'tell me a joke',
  ];
  for (const phrase of phrases) {
    const { reply } = mimiReply(phrase, state());
    assert.match(reply, /160g of protein|149g of protein|goal hit/i, phrase);
  }
  const hit = mimiReply('hi', state({ proteinToday: 200 }));
  assert.match(hit.reply, /goal hit/i);
});

test('calorie counter: balance, near/over warning, eggs past 100% (Ilia)', async () => {
  const { calorieBalance } = await import('../src/mimi.js');
  assert.deepEqual(
    (({ remaining, over, status }) => ({ remaining, over, status }))(
      calorieBalance({ kcalToday: 500, kcalGoal: 2000, proteinToday: 50, proteinGoal: 140 })),
    { remaining: 1500, over: 0, status: 'ok' });
  assert.equal(calorieBalance({ kcalToday: 1800, kcalGoal: 2000 }).status, 'near');
  assert.equal(calorieBalance({ kcalToday: 2150, kcalGoal: 2000 }).status, 'over');
  assert.equal(calorieBalance({ kcalToday: 2150, kcalGoal: 2000 }).over, 150);
  assert.equal(calorieBalance({ kcalToday: 900, kcalGoal: 2000, proteinToday: 160, proteinGoal: 140 }).status, 'protein-done');
  // Too many eggs: protein already past goal, calories keep counting and Mimi says so
  const r = mimiReply('I ate 10 eggs', state({ proteinToday: 150, proteinGoal: 140, kcalToday: 1900, kcalGoal: 2000 }));
  assert.match(r.reply, /Calorie counter: 2615 of 2000 kcal — 615 kcal over/);
  assert.match(r.reply, /Protein past 100% still adds calories/);
  const q = mimiReply('How many calories today?', state({ kcalToday: 500, kcalGoal: 2000 }));
  assert.match(q.reply, /1500 kcal left today/);
  const pt = mimiReply('comi 2 ovos', state({ proteinToday: 150, proteinGoal: 140, kcalToday: 900, kcalGoal: 2000 }), 'pt');
  assert.match(pt.reply, /Contador de calorias/);
});
