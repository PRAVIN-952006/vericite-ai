// Zero-key in-browser semantic embedding engine powered by Transformers.js (Xenova/all-MiniLM-L6-v2).
// Runs locally in WebAssembly with zero backend and zero API keys; falls back cleanly if unavailable.

import { classifySemanticScore, cosineSimilarity } from './engine.mjs';

let extractorPromise = null;
let modelState = 'idle'; // 'idle' | 'loading' | 'ready' | 'unavailable'
const embeddingCache = new Map();

export function getSemanticModelState() {
  return modelState;
}

export async function loadSemanticModel(onStatus) {
  if (extractorPromise) return extractorPromise;
  modelState = 'loading';
  if (onStatus) onStatus('Loading local MiniLM-L6-v2 neural encoder (WebAssembly, zero key)...');

  extractorPromise = (async () => {
    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
      mod.env.allowLocalModels = false;
      const pipe = await mod.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        quantized: true,
        progress_callback: (info) => {
          if (!onStatus) return;
          if (info?.status === 'progress' && typeof info.progress === 'number') {
            onStatus(`Downloading MiniLM-L6-v2 neural model (${Math.round(info.progress)}%)...`);
          }
        }
      });
      modelState = 'ready';
      if (onStatus) onStatus('Local neural encoder ready (Xenova/all-MiniLM-L6-v2)');
      return pipe;
    } catch (err) {
      modelState = 'unavailable';
      extractorPromise = null;
      if (onStatus) onStatus(`Neural encoder unavailable (${err.message}); using lexical fallback.`);
      return null;
    }
  })();

  return extractorPromise;
}

async function embedText(pipe, text) {
  const key = String(text || '').slice(0, 600);
  if (embeddingCache.has(key)) return embeddingCache.get(key);
  const out = await pipe(key, { pooling: 'mean', normalize: true });
  const vec = Array.from(out.data);
  embeddingCache.set(key, vec);
  return vec;
}

export async function scoreClaimSemantically(claimSentence, paperTitle, paperAbstract = '', onStatus) {
  const pipe = await loadSemanticModel(onStatus);
  if (!pipe) return null;
  const hasAbstract = Boolean(String(paperAbstract || '').trim());
  const sourceText = hasAbstract ? `${paperTitle}. ${paperAbstract}` : String(paperTitle || '');
  const [vClaim, vSource] = await Promise.all([
    embedText(pipe, claimSentence),
    embedText(pipe, sourceText)
  ]);
  const sim = cosineSimilarity(vClaim, vSource);
  return {
    ...classifySemanticScore(sim, hasAbstract),
    cosine: Number(sim.toFixed(3)),
    hasAbstract
  };
}
