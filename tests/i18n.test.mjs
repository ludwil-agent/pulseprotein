// Language tests: English is the main language; PT/ES cover every key.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { LANGS, LOCALES, tr, _tables } from '../src/i18n.js';

test('English is first (main language), then Portuguese and Spanish', () => {
  assert.deepEqual(LANGS.map(([code]) => code), ['en', 'pt', 'es']);
  assert.equal(LOCALES.en, 'en-US');
});

test('every language has exactly the same keys, none empty', () => {
  const enKeys = Object.keys(_tables.en).sort();
  for (const lang of ['pt', 'es']) {
    assert.deepEqual(Object.keys(_tables[lang]).sort(), enKeys, lang);
  }
  for (const [lang, table] of Object.entries(_tables)) {
    for (const [key, value] of Object.entries(table)) {
      assert.equal(typeof value, 'string', `${lang}.${key}`);
      assert.ok(value.trim().length > 0, `${lang}.${key} is empty`);
    }
  }
});

test('tr fills variables and falls back to English', () => {
  assert.equal(tr('en', 'readyMsg', { name: ', Alex', goal: 160 }),
    'All set, Alex! Your goal is 160g of protein a day. Shall we hit it? 💚');
  assert.match(tr('pt', 'welcomeTitle'), /Mimi/);
  assert.match(tr('es', 'welcomeTitle'), /Mimi/);
  assert.equal(tr('xx', 'welcomeTitle'), tr('en', 'welcomeTitle'));
  assert.equal(tr('en', 'no_such_key'), 'no_such_key');
});

test('no leftover branding from other projects in any language', () => {
  const all = JSON.stringify(_tables);
  assert.doesNotMatch(all, /metaprotex|ludy/i);
  assert.match(all, /PulseProtein/);
  assert.match(all, /Mimi/);
});
