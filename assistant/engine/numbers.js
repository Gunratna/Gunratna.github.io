// Numbers as people write them, made comparable: "15,000+", "15k" and "fifteen thousand" style words all become plain values.
const WORDS = {
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  twenty: 20,
  thirty: 30,
  hundred: 100,
  thousand: 1000,
  million: 1e6,
  dozen: 12,
  both: 2,
  twice: 2,
  double: 2,
  doubled: 2,
  triple: 3,
  tripled: 3,
};
const HALF = /\b(half|halved|halves|halving)\b/gi; // "half of the reviews" and "50%" are the same claim
// -> ['15000', '80%', '2.5', ...]. "one" is left out, because it is mostly a pronoun.
export function numbersIn(text) {
  const out = new Set();
  let t = String(text);
  t = t.replace(HALF, m => (out.add('50%'), ' '));
  t = t.replace(/(\d[\d,]*(?:\.\d+)?)\s*(%|percent|per cent|k\b|thousand|million|lakh)?/gi, (_, n, unit) => {
    let v = parseFloat(n.replace(/,/g, ''));
    const u = (unit || '').toLowerCase();
    if (u === 'k' || u === 'thousand') v *= 1e3;
    if (u === 'million') v *= 1e6;
    if (u === 'lakh') v *= 1e5;
    out.add(v + (u === '%' || u.startsWith('per') ? '%' : ''));
    return ' ';
  });
  for (const w of t.toLowerCase().match(/[a-z]+/g) || []) if (WORDS[w]) out.add(String(WORDS[w]));
  return [...out];
}
// Vague amounts are claims too: "thousands of forms", "dozens of clients".
export const vagueIn = text =>
  String(text)
    .toLowerCase()
    .match(/\b(dozens|hundreds|thousands|millions|countless)\b/g) || [];
