import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeManuscript,
  autoFixManuscript,
  buildMarkdownAuditReport,
  generateVerifiedBibtex,
  tokenOverlapSimilarity
} from '../src/engine.mjs';
import { PRESETS } from '../src/presets.mjs';

test('AI-drafted manuscript triggers all core integrity rules (VC001-VC007)', () => {
  const flawed = PRESETS.find((p) => p.id === 'llm-draft-flaws');
  const res = analyzeManuscript(flawed.content);
  assert.equal(res.grade, 'F');
  assert.ok(res.trustScore < 45);

  const ids = new Set(res.findings.map((f) => f.id));
  for (const expected of ['VC001', 'VC002', 'VC003', 'VC004', 'VC005', 'VC006', 'VC007']) {
    assert.ok(ids.has(expected), `Expected ${expected} to trigger`);
  }
});

test('LaTeX \\cite and \\bibitem parser detects orphaned keys and ratio errors', () => {
  const tex = PRESETS.find((p) => p.id === 'latex-manuscript');
  const res = analyzeManuscript(tex.content);
  const ids = new Set(res.findings.map((f) => f.id));
  assert.ok(ids.has('VC002')); // unknown2025
  assert.ok(ids.has('VC003')); // unused2020
  assert.ok(ids.has('VC005')); // 14 of 20 (60%)
});

test('Auto-Fix repairs mismatched ratios, superlatives, and unused references', () => {
  const flawed = PRESETS.find((p) => p.id === 'llm-draft-flaws');
  const beforeFlawed = analyzeManuscript(flawed.content);
  const { fixed: fixedFlawed, edits } = autoFixManuscript(flawed.content);
  assert.ok(edits.length >= 3);
  assert.ok(fixedFlawed.includes('16 of 20 (80.0%)'));
  const afterFlawed = analyzeManuscript(fixedFlawed);
  assert.ok(afterFlawed.findings.length < beforeFlawed.findings.length);

  const tex = PRESETS.find((p) => p.id === 'latex-manuscript');
  const beforeTex = analyzeManuscript(tex.content);
  const { fixed: fixedTex } = autoFixManuscript(tex.content);
  const afterTex = analyzeManuscript(fixedTex);
  assert.ok(afterTex.trustScore > beforeTex.trustScore);
});

test('Token similarity scores matching vs unrelated titles cleanly', () => {
  const same = tokenOverlapSimilarity('Attention Is All You Need NeurIPS 2017', 'Attention Is All You Need');
  const diff = tokenOverlapSimilarity('Synthetic Clinical Benchmarks 2029', 'Quantum Gravity Loops');
  assert.ok(same >= 0.8);
  assert.ok(diff < 0.2);
});

test('Verified camera-ready abstract scores Grade A (100/100, 0 findings)', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const res = analyzeManuscript(clean.content);
  assert.equal(res.grade, 'A');
  assert.equal(res.trustScore, 100);
  assert.equal(res.findings.length, 0);
});

test('BibTeX and Markdown report exporters produce structured output', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const bib = generateVerifiedBibtex(clean.content);
  assert.ok(bib.includes('@misc{ref_1,'));
  assert.ok(bib.includes('doi = {10.17487/RFC7515}'));

  const report = buildMarkdownAuditReport(analyzeManuscript(clean.content));
  assert.ok(report.includes('Trust Score:** 100/100'));
});
