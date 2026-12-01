import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeManuscript,
  auditBatch,
  autoFixManuscript,
  buildBatchCsv,
  buildMarkdownAuditReport,
  computeLineDiff,
  evaluateClaimSupport,
  generateVerifiedBibtex,
  parseReferences,
  splitSections,
  tokenOverlapSimilarity
} from '../src/engine.mjs';
import { PRESETS } from '../src/presets.mjs';

test('AI-drafted manuscript triggers all core integrity rules (VC001-VC007)', () => {
  const flawed = PRESETS.find((p) => p.id === 'llm-draft-flaws');
  const res = analyzeManuscript(flawed.content);
  assert.equal(res.grade, 'F');
  assert.ok(res.trustScore < 45);
  assert.ok(res.citedClaims.length >= 1);

  const ids = new Set(res.findings.map((f) => f.id));
  for (const expected of ['VC001', 'VC002', 'VC003', 'VC004', 'VC005', 'VC006', 'VC007']) {
    assert.ok(ids.has(expected), `Expected ${expected} to trigger`);
  }
});

test('LaTeX \\cite and \\bibitem parser detects orphaned keys and ratio errors', () => {
  const tex = PRESETS.find((p) => p.id === 'latex-manuscript');
  const res = analyzeManuscript(tex.content);
  const ids = new Set(res.findings.map((f) => f.id));
  assert.ok(ids.has('VC002'));
  assert.ok(ids.has('VC003'));
  assert.ok(ids.has('VC005'));
});

test('LaTeX multi-key \\cite{a,b} and optional \\bibitem[Label]{key} parse cleanly', () => {
  const doc = [
    '\\section{Eval}',
    'Prior benchmarks improved throughput by 2.4x \\cite{alpha2023, beta2024}.',
    '\\begin{thebibliography}{9}',
    '\\bibitem[Alpha 2023]{alpha2023} Alpha et al., Fast Systems, 2023.',
    '\\bibitem[Beta 2024]{beta2024} Beta et al., Reliable Kernels, 2024.',
    '\\end{thebibliography}'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.citationsUsed, 2);
  assert.equal(res.stats.referencesListed, 2);
  assert.equal(res.findings.length, 0);
  assert.equal(res.trustScore, 100);
});

test('Auto-Fix repairs mismatched ratios, superlatives, and unused references + produces line diff', () => {
  const flawed = PRESETS.find((p) => p.id === 'llm-draft-flaws');
  const beforeFlawed = analyzeManuscript(flawed.content);
  const { fixed: fixedFlawed, edits } = autoFixManuscript(flawed.content);
  assert.ok(edits.length >= 3);
  assert.ok(fixedFlawed.includes('16 of 20 (80.0%)'));
  const afterFlawed = analyzeManuscript(fixedFlawed);
  assert.ok(afterFlawed.findings.length < beforeFlawed.findings.length);

  const diff = computeLineDiff(flawed.content, fixedFlawed);
  assert.ok(diff.some((d) => d.type === 'del'));
  assert.ok(diff.some((d) => d.type === 'add'));

  const tex = PRESETS.find((p) => p.id === 'latex-manuscript');
  const beforeTex = analyzeManuscript(tex.content);
  const { fixed: fixedTex } = autoFixManuscript(tex.content);
  const afterTex = analyzeManuscript(fixedTex);
  assert.ok(afterTex.trustScore > beforeTex.trustScore);
});

test('Auto-Fix is idempotent on already-fixed manuscripts', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const { fixed, edits } = autoFixManuscript(clean.content);
  assert.equal(edits.length, 0);
  assert.equal(fixed, clean.content);
});

test('Percentage breakdown sum mismatch triggers VC005', () => {
  const text = 'In our cohort breakdown, samples were distributed across 40% train, 30% val, and 15% test.';
  const res = analyzeManuscript(text);
  assert.ok(res.findings.some((f) => f.id === 'VC005' && f.evidence.includes('85.0%')));
});

test('Self-experiment phrasing does not false-positive VC001', () => {
  const text = 'In our experiments, we measured a 32.5% reduction in memory overhead across 100 runs.';
  const res = analyzeManuscript(text);
  assert.equal(res.findings.filter((f) => f.id === 'VC001').length, 0);
});

test('Claim-vs-Abstract alignment detects misattributed vs aligned citations', () => {
  const misattributed = evaluateClaimSupport(
    'Previous clinical evaluations demonstrated strong generalization on structured hospital radiology cohorts [1].',
    'Attention Is All You Need',
    'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms for machine translation.'
  );
  assert.equal(misattributed.status, 'MISATTRIBUTED');

  const aligned = evaluateClaimSupport(
    'Transformer attention mechanisms improved sequence transduction and machine translation quality [1].',
    'Attention Is All You Need',
    'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms for machine translation.'
  );
  assert.equal(aligned.status, 'ALIGNED');
});

test('Claim-vs-Abstract strips JATS XML tags from Crossref abstracts', () => {
  const aligned = evaluateClaimSupport(
    'Federated learning improves clinical triage accuracy across hospital cohorts [1].',
    'Clinical Triage',
    '<jats:p>We evaluate <jats:italic>federated</jats:italic> learning for clinical triage across hospital cohorts.</jats:p>'
  );
  assert.equal(aligned.status, 'ALIGNED');
  assert.ok(aligned.sharedTerms.includes('federated'));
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

test('Empty input safely returns 100/100 with zero findings', () => {
  const res = analyzeManuscript('');
  assert.equal(res.trustScore, 100);
  assert.equal(res.findings.length, 0);
});

test('splitSections and parseReferences handle named author-year keys', () => {
  const doc = 'Prior work shows gains [Smith2024].\n\n## Bibliography\n[Smith2024] Smith, J. Neural Auditing, 2024.';
  const { refsText } = splitSections(doc);
  const refs = parseReferences(refsText);
  assert.ok(refs.has('Smith2024'));
});

test('BibTeX and Markdown report exporters produce structured output', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const bib = generateVerifiedBibtex(clean.content);
  assert.ok(bib.includes('@misc{ref_1,'));
  assert.ok(bib.includes('doi = {10.17487/RFC7515}'));

  const report = buildMarkdownAuditReport(analyzeManuscript(clean.content));
  assert.ok(report.includes('Trust Score:** 100/100'));
});

test('auditBatch aggregates classroom submissions and computes pass rate', () => {
  const batch = auditBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
  assert.equal(batch.summary.count, 4);
  assert.equal(batch.summary.passCount, 1);
  assert.equal(batch.summary.passRate, 25);
  assert.ok(batch.summary.totalCritical >= 3);
});

test('buildBatchCsv escapes titles and outputs valid CSV rows', () => {
  const batch = auditBatch(PRESETS.slice(0, 2).map((p) => ({ name: p.name, content: p.content })));
  const csv = buildBatchCsv(batch);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('Manuscript,TrustScore,Grade'));
});
