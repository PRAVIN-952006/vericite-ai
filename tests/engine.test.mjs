import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeManuscript,
  buildMarkdownAuditReport,
  generateVerifiedBibtex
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
