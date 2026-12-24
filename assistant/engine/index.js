// createEngine({ base, callModel, now }): loads the small trained model once and hands back the engine. Without it, keyword rules stand in.
import { makeEngine } from './engine.js';
import { stub } from './brain.stub.js';
export async function createEngine({ base = './', brain = null, ...rest } = {}) {
  if (!brain)
    try {
      brain = await (await import('./brain.js')).loadBrain(base);
    } catch {
      brain = stub;
    } // brain.js and brain.bin arrive together, or not at all
  // The library of open guides is fetched when the first question about an idea arrives.
  const library =
    rest.library === undefined
      ? async () => (await import('./library.js')).loadLibrary(new URL('./', import.meta.url).href)
      : rest.library;
  return makeEngine({ brain, ...rest, library });
}
export { STEPS } from './engine.js';
export { VERSION, PASSAGES, FACTS } from './facts.js';
export { CONCEPTS, NOTES } from './concepts.js';
