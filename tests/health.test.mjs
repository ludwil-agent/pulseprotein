// Health category tests (Mayur Nayak's suggestion): Mimi categorizes food
// as healthy / watch and suggests a healthier alternative, without judging.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FOODS, HEALTH_WATCH, foodHealth } from '../src/foods.js';
import { mimiReply, estimateFood, findFood } from '../src/mimi.js';

const state = (extra = {}) => ({
  proteinToday: 0, proteinGoal: 160, kcalToday: 0,
  waterToday: 0, waterGoal: 2800, stock: [], replyCount: 0, ...extra,
});

test('every food has a category; natural foods are healthy', () => {
  for (const food of FOODS) {
    const h = foodHealth(food);
    assert.ok(h.category === 'healthy' || h.category === 'watch', food.name);
  }
  for (const name of ['chicken breast', 'egg', 'salmon', 'banana', 'oats', 'water', 'greek yogurt']) {
    assert.equal(foodHealth(findFood(name)).category, 'healthy', name);
  }
});

test('watch foods point to a real, healthy alternative in the database', () => {
  const names = new Set(FOODS.map((f) => f.name));
  for (const [name, alternative] of Object.entries(HEALTH_WATCH)) {
    assert.ok(names.has(name), `watch food exists: ${name}`);
    assert.ok(names.has(alternative), `alternative exists: ${alternative}`);
    assert.equal(foodHealth(findFood(alternative)).category, 'healthy', alternative);
    assert.equal(foodHealth(findFood(name)).alternative.name, alternative);
  }
  assert.equal(foodHealth(null), null);
  assert.equal(foodHealth({ name: 'unknown thing' }).category, 'healthy'); // only called with DB foods
});

test('estimateFood carries health category and alternative', () => {
  const soda = estimateFood('a can of soda');
  assert.equal(soda.health, 'watch');
  assert.equal(soda.alternative, 'coconut water');
  const eggs = estimateFood('2 eggs');
  assert.equal(eggs.health, 'healthy');
  assert.equal(eggs.alternative, null);
});

test('logging a watch food suggests a swap, without judging (EN)', () => {
  const { reply, actions } = mimiReply('I drank a can of soda', state());
  assert.equal(actions[0].health, 'watch');
  assert.equal(actions[0].alternative, 'coconut water');
  assert.match(reply, /watch/);
  assert.match(reply, /coconut water/);
  assert.match(reply, /no judgment/i);
  assert.doesNotMatch(reply, /bad|shame|guilty|never eat/i);
});

test('logging a healthy food praises the category (EN)', () => {
  const { reply, actions } = mimiReply('I ate 2 scrambled eggs', state());
  assert.equal(actions[0].health, 'healthy');
  assert.match(reply, /healthy category/i);
});

test('watch swap works in Portuguese and Spanish', () => {
  const pt = mimiReply('bebi uma lata de refrigerante', state(), 'pt');
  assert.equal(pt.actions[0].health, 'watch');
  assert.match(pt.reply, /atenção/);
  assert.match(pt.reply, /coconut water/);
  assert.match(pt.reply, /sem julgamento/);

  const es = mimiReply('comí una hamburguesa', state(), 'es');
  assert.equal(es.actions[0].health, 'watch');
  assert.match(es.reply, /atención/);
  assert.match(es.reply, /sandwich/);
});

test('"is it healthy?" answers the category and does not log', () => {
  const en = mimiReply('is soda healthy?', state());
  assert.equal(en.actions.length, 0);
  assert.match(en.reply, /watch/);
  assert.match(en.reply, /coconut water/);

  const pt = mimiReply('ovo cozido é saudável?', state(), 'pt');
  assert.equal(pt.actions.length, 0);
  assert.match(pt.reply, /saudável/);

  const es = mimiReply('¿la banana es saludable?', state(), 'es');
  assert.equal(es.actions.length, 0);
  assert.match(es.reply, /saludable/);
});

test('stock purchases carry the category but no swap lecture', () => {
  const { reply, actions } = mimiReply('I bought 2 kg of sausage', state());
  assert.equal(actions[0].type, 'stock');
  assert.equal(actions[0].health, 'watch');
  assert.doesNotMatch(reply, /watch/);
});

test('world database: 1,118 foods and drinks BR/US/world, all categorized (2026-12-26)', () => {
  assert.equal(FOODS.length, 1118);
  assert.ok(FOODS.filter((f) => f.liquid).length >= 140, 'drinks/liquids covered');
  for (const name of ['sushi', 'energy drink', 'red wine', 'whey isolate', 'tambaqui', 'açaí com granola', 'suco de maracujá', 'bebida energetica', 'ribeye steak', 'bife ancho', 'cornbread', 'pão de milho', 'mac and cheese', 'clam chowder', 'tacacá', 'refrigerante de guaraná', 'bagel', 'edamame', 'dragon fruit', 'pitaia']) {
    assert.ok(findFood(name), `knows ${name}`);
  }
  const energy = estimateFood('a can of energy drink');
  assert.equal(energy.health, 'watch');
  assert.equal(energy.alternative, 'coffee');
  const { actions } = mimiReply('I ate 6 sushi', state());
  assert.ok(actions[0].protein > 0);
});
