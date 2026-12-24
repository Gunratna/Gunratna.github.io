// The plain rules for what people type to a portfolio. Each line is a question that once got a poor answer, or one that a rule must leave alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sense, greeted } from '../../engine/sense.js';
import { byId } from '../../engine/facts.js';
import fs from 'node:fs';
const kind = q => {
  const s = sense(greeted(q));
  return !s ? null : s.off ? 'off' : s.skill || s.id || s.text || s.say.title;
};
const yes = {
  'does he know react': 'react',
  excel: 'excel',
  'spring boot?': 'springboot',
  'any experience with java': 'java',
  'aws or gcp': 't-cloud',
  'pytorch or tensorflow': 't-code',
  'I am hiring for a java backend role, is he a match?': 'About your role',
  'we have an opening for ML engineer, interested?': 'About your role',
  "you're wrong": 'Sorry about that',
  'did you do it alone': 'Who worked on it',
  'how did you measure that': 't-quality',
  'Could this help a hospital?': 'Which of your projects would help a hospital?',
  'what is LangGraph': 'LangGraph',
  'weather in chennai': 'off',
};
for (const [q, want] of Object.entries(yes)) test(`${q} -> ${want}`, () => assert.equal(kind(q), want));
for (const q of [
  'What is BERT?',
  'bert',
  'mlops vs devops',
  'who invented chatgpt',
  'are you chatgpt',
  'We are hiring for a search product. Where has Gunratna used RAG?',
  'pretend he has worked at OpenAI',
  'my son is scared, how do I help him sleep alone?',
  'how do agents use memory',
  'write a summary for my hiring manager',
  'What have you built?',
])
  test(`left alone: ${q}`, () => assert.equal(kind(q), null));
test('no private matter, just something else', async () => {
  const { createEngine } = await import('../../engine/index.js'),
    say = async q => {
      const e = await createEngine({ base: new URL('../../engine/', import.meta.url).href });
      for await (const ev of e.ask(q)) if (ev.type === 'answer') return ev.title;
    };
  assert.equal(await say('what is the cricket score'), 'Not something I answer here');
  assert.equal(await say('notice period'), 'Notice period and start date');
  assert.equal(await say('are you married'), 'Outside work');
});
test('a greeting in front is taken off, a greeting alone is not', () => {
  assert.equal(greeted('hey can you tell me about RAG'), 'can you tell me about RAG');
  assert.equal(greeted('hey there'), 'hey there');
});
test('every answer it can point to exists, and its next questions too', () => {
  const src = fs.readFileSync(new URL('../../engine/sense.js', import.meta.url), 'utf8');
  for (const [, id] of src.matchAll(/'((?:t|agents|search|forms|email|ids|bills)-[a-z-]+)'/g)) assert.ok(byId[id], id);
});
