// The page may only claim what was measured. If a number changes, this fails until the words on the page are changed too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PARTS, ASIDE } from '../../page/js/parts.js';
import { SOURCES } from '../../engine/models.js';
import { PASSAGES } from '../../engine/facts.js';
const read = f => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url))),
  R = read('results.json'),
  P = read('parts.json'),
  G = read('rag_results.json'),
  F = read('fresh_results.json'),
  all = Object.fromEntries([...PARTS, ...ASIDE].map(p => [p.id, `${p.does} ${p.big} ${p.of} ${p.left || ''}`]));
const pct = ([k, n]) => `${Math.round((k / n) * 100)}%`,
  num = n => n.toLocaleString('en-US'),
  has = (id, ...words) => words.forEach(w => assert.ok(all[id].includes(w), `${id} should say "${w}"`));
test('gate', () =>
  has(
    'gate',
    `${pct(F.practical)} of ${F.practical[1]} new practical questions`,
    `The first version managed ${pct(F.before.practical)}`,
    pct([R.gate.offPassed[1] - R.gate.offPassed[0], R.gate.offPassed[1]]),
    String(R.gate.offPassed[1]),
    pct([R.gate.trickPassed[1] - R.gate.trickPassed[0], R.gate.trickPassed[1]]),
    String(R.gate.trickPassed[1]),
    pct(R.gate.nearPassed),
  ));
test('written answers', () =>
  has('written', pct(R.written.right), String(R.written.right[1]), String(PASSAGES.length)));
test('guides', () =>
  has(
    'guides',
    `${G['both together'].top3[0]} of ${G['both together'].top3[1]}`,
    `alone found ${G['words only'].top3[0]}`,
    num(P.speed.passages),
  ));
test('memory', () => has('memory', pct(R.memory.hits), String(R.memory.hits[1]), pct(R.memory.wrong)));
test('budget', () =>
  has('budget', `${num(P.crowd.enough.answered)} of ${num(P.crowd.enough.fair)}`, `got to ${P.crowd.one.answered}`));
test('router', () => {
  has(
    'router',
    String(P.router.questionsUntilItLeft),
    `${P.router.goodInNext100}%`,
    `${P.router.goodIfFixed}%`,
    `${P.router.runs} simulated`,
  );
  const n = where => SOURCES.filter(s => !s.off && !s.only && (!where || s.where === where)).length,
    word = k => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][k];
  has('router', `${word(n())} free models`);
  has('models', `${word(n('Cloudflare'))} models at Cloudflare and ${word(n('OpenRouter')).toLowerCase()} at OpenRouter`);
});
test('models', () => has('models', pct([R.saved.spent, R.saved.everyQuestionToTheLarge]), num(R.questions)));
test('check', () => {
  const c = P.check,
    L = [c.numberCaught, c.toolCaught, c.praiseCaught, c.companyCaught],
    s = i => num(L.reduce((a, x) => a + x[i], 0));
  has('check', `${s(0)} of ${s(1)}`);
  assert.equal(c.trueSentencesKept[0], c.trueSentencesKept[1]);
});
test('tests', () => has('tests', num(R.questions + F.questions)));
test('small model', () => {
  assert.ok(P.speed.readMs < 2);
  has('read', '2 million', '1.6 MB');
  assert.equal((P.speed.bytes / 1e6).toFixed(1), '1.6');
});
