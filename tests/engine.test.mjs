import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeManuscript,
  auditBatch,
  autoFixManuscript,
  buildBatchCsv,
  buildMarkdownAuditReport,
  classifySemanticScore,
  computeLineDiff,
  cosineSimilarity,
  evaluateClaimSupport,
  extractSentencesWithOffsets,
  generateVerifiedBibtex,
  parseBibtexEntries,
  parseReferences,
  reconstructOpenAlexAbstract,
  splitSections,
  tokenOverlapSimilarity
} from '../src/engine.mjs';
import { PRESETS } from '../src/presets.mjs';

test('1. AI-drafted manuscript triggers all core integrity rules (VC001-VC007)', () => {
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

test('2. LaTeX \\cite and \\bibitem parser detects orphaned keys and ratio errors', () => {
  const tex = PRESETS.find((p) => p.id === 'latex-manuscript');
  const res = analyzeManuscript(tex.content);
  const ids = new Set(res.findings.map((f) => f.id));
  assert.ok(ids.has('VC002'));
  assert.ok(ids.has('VC003'));
  assert.ok(ids.has('VC005'));
});

test('3. Complex LaTeX \\cite[p. 4]{a,b} and \\citep[see][p. 12]{b} parse cleanly with 0 false positives', () => {
  const doc = [
    '\\section{Eval}',
    'Prior benchmarks improved throughput by 2.4x \\cite[p. 4]{alpha2023, beta2024} and reduced latency by 18% \\citep[see][p. 12]{beta2024}.',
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

test('4. APA parenthetical (Kaplan et al., 2020; Hoffmann et al., 2022) + numbered-dot refs reconcile cleanly', () => {
  const doc = [
    'Scaling laws predict 35% compute savings (Kaplan et al., 2020; Hoffmann et al., 2022).',
    '',
    '## References',
    '1. Kaplan, J. et al. (2020). Scaling Laws for Neural Language Models.',
    '2. Hoffmann, J. et al. (2022). Training Compute-Optimal Large Language Models.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.citationsUsed, 2);
  assert.equal(res.stats.referencesListed, 2);
  assert.equal(res.findings.length, 0);
  assert.equal(res.trustScore, 100);
});

test('5. APA author-year bibliography without numbers reconciles with parenthetical citations', () => {
  const doc = [
    'Prior studies reported 42% accuracy gains (Vaswani et al., 2017).',
    '',
    '## References',
    'Vaswani, A. et al. (2017). Attention Is All You Need. NeurIPS.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.citationsUsed, 1);
  assert.equal(res.stats.referencesListed, 1);
  assert.equal(res.findings.length, 0);
});

test('6. [Author, Year] bracket citations reconcile with bibliography', () => {
  const doc = [
    'Recent evaluations achieved 19.5% faster decoding [Vaswani, 2017].',
    '',
    '## References',
    'Vaswani, A. et al. (2017). Attention Is All You Need. NeurIPS.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.length, 0);
});

test('7. VC007 catches [INSERT TABLE 2] and (??) without dead \\b boundary bugs', () => {
  const doc = [
    'Table metrics are pending [INSERT TABLE 2] and variance is unknown (??).',
    '',
    '## References',
    '[1] Smith, A. Baseline Study, 2024.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  const vc7 = res.findings.filter((f) => f.id === 'VC007');
  assert.ok(vc7.length >= 1);
  assert.ok(!res.findings.some((f) => f.id === 'VC002'));
});

test('8. VC005 catches 16/20 (75%), 14 out of 20 subjects (60%), and comprised sums', () => {
  const doc = [
    'In our study, 16/20 (75%) passed and 14 out of 20 subjects (60%) completed follow-up.',
    'Our cohort comprised 40% men, 35% women, and 10% non-binary participants.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  const vc5 = res.findings.filter((f) => f.id === 'VC005');
  assert.equal(vc5.length, 3);
});

test('9. VC005 does NOT false-positive on valid 95% CI + 50%/50% split', () => {
  const doc = 'In our evaluation, the 95% CI split was 50% train and 50% test.';
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.filter((f) => f.id === 'VC005').length, 0);
});

test('10. Markdown link [GitHub](url) and et al. do not trigger false VC002 or sentence split', () => {
  const doc = [
    'As shown in [GitHub](https://github.com/example), Vaswani et al. reported 28.4% BLEU [1].',
    '',
    '## References',
    '[1] Vaswani, A. et al. Attention Is All You Need. NeurIPS 2017.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.sentences, 1);
  assert.equal(res.findings.length, 0);
  assert.equal(res.trustScore, 100);
});

test('11. Valid arXiv ID containing 203x (arXiv:2401.12034) does NOT trigger VC004', () => {
  const doc = [
    'Vision encoders reduced FLOPs by 22% [1].',
    '',
    '## References',
    '[1] Doe, J. Efficient Vision Encoders. arXiv:2401.12034, 2024.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.filter((f) => f.id === 'VC004').length, 0);
  assert.equal(res.trustScore, 100);
});

test('12. True future year (2029) and placeholder DOI still trigger VC004', () => {
  const doc = [
    'Results improved by 10% [1].',
    '',
    '## References',
    '[1] Smith, J. Future Paper, 2029. doi:10.0000/placeholder.1'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.filter((f) => f.id === 'VC004').length, 1);
});

test('13. Exact character offsets are attached to findings for accurate inline highlighting', () => {
  const doc = 'First TBD sentence here. Second sentence also has TBD inside it.';
  const res = analyzeManuscript(doc);
  const vc7 = res.findings.filter((f) => f.id === 'VC007');
  assert.equal(vc7.length, 2);
  assert.ok(vc7[0].start >= 0 && vc7[1].start > vc7[0].start);
  assert.equal(doc.slice(vc7[0].start, vc7[0].end), 'TBD');
  assert.equal(doc.slice(vc7[1].start, vc7[1].end), 'TBD');
});

test('14. Auto-Fix repairs slash ratios, noun ratios, superlatives, and unused refs + produces line diff', () => {
  const doc = [
    'In our study, 16/20 (75%) passed and 14 out of 20 subjects (60%) finished.',
    'Our method proves conclusively that latency drops [1].',
    '',
    '## References',
    '[1] Real Paper, 2023.',
    '[2] Unused Paper, 2022.'
  ].join('\n');
  const { fixed, edits } = autoFixManuscript(doc);
  assert.ok(edits.length >= 4);
  assert.ok(fixed.includes('16/20 (80.0%)'));
  assert.ok(fixed.includes('14 out of 20 subjects (70.0%)'));
  assert.ok(!fixed.includes('[2] Unused Paper'));
  const diff = computeLineDiff(doc, fixed);
  assert.ok(diff.some((d) => d.type === 'del'));
  assert.ok(diff.some((d) => d.type === 'add'));
});

test('15. Auto-Fix is idempotent on already-clean manuscripts', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const { fixed, edits } = autoFixManuscript(clean.content);
  assert.equal(edits.length, 0);
  assert.equal(fixed, clean.content);
});

test('16. Self-experiment phrasing (cohort/evaluation/ablation) does not false-positive VC001', () => {
  const text = 'In our cohort breakdown, 50% were male and 50% were female. In our evaluation, we measured a 32.5% speedup.';
  const res = analyzeManuscript(text);
  assert.equal(res.findings.filter((f) => f.id === 'VC001').length, 0);
});

test('17. Claim-vs-Abstract alignment distinguishes ALIGNED, MISATTRIBUTED, and TITLE-ONLY', () => {
  const mis = evaluateClaimSupport(
    'Previous clinical evaluations demonstrated strong generalization on structured hospital radiology cohorts [1].',
    'Attention Is All You Need',
    'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms for machine translation.'
  );
  assert.equal(mis.status, 'MISATTRIBUTED');

  const aligned = evaluateClaimSupport(
    'Transformer attention mechanisms improved sequence transduction and machine translation quality [1].',
    'Attention Is All You Need',
    'We propose a new simple network architecture, the Transformer, based solely on attention mechanisms for machine translation.'
  );
  assert.equal(aligned.status, 'ALIGNED');

  const titleOnly = evaluateClaimSupport(
    'Automated chest X-ray triage cut emergency wait times by 35% [1].',
    'Deep Learning for Thoracic Radiograph Screening',
    ''
  );
  assert.equal(titleOnly.status, 'TITLE-ONLY');
});

test('18. Claim-vs-Abstract strips JATS XML tags from Crossref abstracts', () => {
  const aligned = evaluateClaimSupport(
    'Federated learning improves clinical triage accuracy across hospital cohorts [1].',
    'Clinical Triage',
    '<jats:p>We evaluate <jats:italic>federated</jats:italic> learning for clinical triage across hospital cohorts.</jats:p>'
  );
  assert.equal(aligned.status, 'ALIGNED');
  assert.ok(aligned.sharedTerms.includes('federated'));
});

test('19. OpenAlex abstract_inverted_index reconstruction restores full plain text', () => {
  const abs = reconstructOpenAlexAbstract({
    We: [0],
    propose: [1],
    a: [2],
    Transformer: [3],
    architecture: [4]
  });
  assert.equal(abs, 'We propose a Transformer architecture');
});

test('20. Cosine similarity and semantic classification thresholds behave accurately', () => {
  assert.equal(Number(cosineSimilarity([1, 0, 0], [1, 0, 0]).toFixed(3)), 1);
  assert.equal(Number(cosineSimilarity([1, 0, 0], [0, 1, 0]).toFixed(3)), 0);
  assert.equal(classifySemanticScore(0.58, true).status, 'ALIGNED');
  assert.equal(classifySemanticScore(0.31, true).status, 'PARTIAL');
  assert.equal(classifySemanticScore(0.12, true).status, 'MISATTRIBUTED');
  assert.equal(classifySemanticScore(0.18, false).status, 'TITLE-ONLY');
});

test('21. Standalone .bib file uploads parse BibTeX entries cleanly', () => {
  const bib = [
    '@inproceedings{vaswani2017attention,',
    '  author = {Vaswani, Ashish and Shazeer, Noam},',
    '  title = {Attention Is All You Need},',
    '  booktitle = {NeurIPS},',
    '  year = {2017},',
    '  doi = {10.48550/arXiv.1706.03762}',
    '}'
  ].join('\n');
  const entries = parseBibtexEntries(bib);
  assert.equal(entries.size, 1);
  assert.equal(entries.get('vaswani2017attention').year, '2017');
  const res = analyzeManuscript(bib);
  assert.equal(res.stats.referencesListed, 1);
  assert.equal(res.findings.length, 0);
});

test('22. BibTeX exporter produces structured author, title, journal, year, and doi fields', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const bib = generateVerifiedBibtex(clean.content);
  assert.ok(bib.includes('@article{ref_1,'));
  assert.ok(bib.includes('author = {'));
  assert.ok(bib.includes('title = {'));
  assert.ok(bib.includes('doi = {10.17487/RFC7515}'));
});

test('23. Markdown report exporter outputs Trust Score and findings', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const report = buildMarkdownAuditReport(analyzeManuscript(clean.content));
  assert.ok(report.includes('Trust Score:** 100/100'));
});

test('24. Token similarity scores matching vs unrelated titles cleanly', () => {
  const same = tokenOverlapSimilarity('Attention Is All You Need NeurIPS 2017', 'Attention Is All You Need');
  const diff = tokenOverlapSimilarity('Synthetic Clinical Benchmarks 2029', 'Quantum Gravity Loops');
  assert.ok(same >= 0.8);
  assert.ok(diff < 0.2);
});

test('25. Verified camera-ready abstract scores Grade A (100/100, 0 findings)', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const res = analyzeManuscript(clean.content);
  assert.equal(res.grade, 'A');
  assert.equal(res.trustScore, 100);
  assert.equal(res.findings.length, 0);
});

test('26. Empty input safely returns 100/100 with zero findings', () => {
  const res = analyzeManuscript('');
  assert.equal(res.trustScore, 100);
  assert.equal(res.findings.length, 0);
});

test('27. Abbreviations (Fig., Dr., e.g., i.e., p.) do not shatter sentences', () => {
  const s = extractSentencesWithOffsets('Dr. Smith showed (e.g., Fig. 2, p. 14) that throughput rose 2.1x [1].');
  assert.equal(s.length, 1);
});

test('28. Graph metadata reports totalClaims and totalRefs for truncation transparency', () => {
  const clean = PRESETS.find((p) => p.id === 'clean-verified-paper');
  const res = analyzeManuscript(clean.content);
  assert.equal(typeof res.graph.totalClaims, 'number');
  assert.equal(typeof res.graph.totalRefs, 'number');
});

test('29. splitSections and parseReferences handle named author-year keys', () => {
  const doc = 'Prior work shows gains [Smith2024].\n\n## Bibliography\n[Smith2024] Smith, J. Neural Auditing, 2024.';
  const { refsText } = splitSections(doc);
  const refs = parseReferences(refsText);
  assert.ok(refs.has('Smith2024'));
});

test('30. auditBatch aggregates classroom submissions and computes pass rate', () => {
  const batch = auditBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
  assert.equal(batch.summary.count, 4);
  assert.equal(batch.summary.passCount, 1);
  assert.equal(batch.summary.passRate, 25);
  assert.ok(batch.summary.totalCritical >= 3);
});

test('31. buildBatchCsv escapes titles and outputs valid CSV rows', () => {
  const batch = auditBatch(PRESETS.slice(0, 2).map((p) => ({ name: p.name, content: p.content })));
  const csv = buildBatchCsv(batch);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('Manuscript,TrustScore,Grade'));
});

test('32. LaTeX escaped percentages (\\%) and \\section*{References} are fully audited', () => {
  const doc = [
    'Latency dropped by 47.3\\% across clinics.',
    'In our study, 16/20 (75\\%) passed and our cohort comprised 40\\% A, 35\\% B, and 10\\% C.',
    'Our method is 100\\% accurate with XX\\% variance [1].',
    '',
    '\\section*{References}',
    '[1] Smith, A. Clinical Latency Study, 2024.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.referencesListed, 1);
  const ids = new Set(res.findings.map((f) => f.id));
  for (const expected of ['VC001', 'VC005', 'VC006', 'VC007']) {
    assert.ok(ids.has(expected), `Expected ${expected} on LaTeX \\% input`);
  }
  const { fixed } = autoFixManuscript(doc);
  assert.ok(fixed.includes('16/20 (80.0\\%)'));
});

test('33. Narrative APA (Kaplan et al. (2020)) and IEEE numeric ranges ([1-3]) reconcile cleanly', () => {
  const doc = [
    'Kaplan et al. (2020) showed scaling reduces loss by 35%.',
    'Prior systems cut wall-clock time by 28% [1-3].',
    '',
    '## References',
    '[1] Kaplan, J. et al. Scaling Laws, 2020.',
    '[2] Hoffmann, J. et al. Compute-Optimal LLMs, 2022.',
    '[3] Brown, T. et al. Few-Shot Learners, 2020.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.citationsUsed, 3);
  assert.equal(res.findings.length, 0);
  assert.equal(res.trustScore, 100);
});

test('34. Title containing 2030 with valid 2024 pub year passes, while fabricated 2045 triggers VC004', () => {
  const doc = [
    'Global guidelines target 50% coverage [1], while speculative benchmarks claim 90% [2].',
    '',
    '## References',
    '[1] World Health Organization. Global Health Strategy 2030. WHO Press, 2024.',
    '[2] Doe, J. Post-AGI Benchmarks. Journal of Future AI, 2045.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  const vc4 = res.findings.filter((f) => f.id === 'VC004');
  assert.equal(vc4.length, 1);
  assert.equal(vc4[0].location, 'Reference [2]');
});

test('35. BibTeX journal/booktitle field survives parseBibtexEntries -> generateVerifiedBibtex round-trip', () => {
  const bib = [
    '@inproceedings{vaswani2017attention,',
    '  author = {Vaswani, Ashish and Shazeer, Noam},',
    '  title = {Attention Is All You Need},',
    '  booktitle = {NeurIPS},',
    '  year = {2017},',
    '  doi = {10.48550/arXiv.1706.03762}',
    '}'
  ].join('\n');
  const parsed = parseBibtexEntries(bib);
  assert.equal(parsed.get('vaswani2017attention').journal, 'NeurIPS');
  const exported = generateVerifiedBibtex(bib);
  assert.ok(exported.includes('journal = {NeurIPS}'));
});

test('36. Multiple VC007 placeholders in a single sentence are ALL captured with exact offsets', () => {
  const doc = 'Table metrics are pending [INSERT TABLE 2] and variance is unknown (??).';
  const res = analyzeManuscript(doc);
  const vc7 = res.findings.filter((f) => f.id === 'VC007');
  assert.equal(vc7.length, 2);
  assert.equal(doc.slice(vc7[0].start, vc7[0].end), '[INSERT TABLE 2]');
  assert.equal(doc.slice(vc7[1].start, vc7[1].end), '??');
});

test('37. Non-citation parentheticals, dates, datasets & conferences do NOT trigger false VC002', () => {
  const doc = [
    'Data were collected through (May 2024), evaluated on ImageNet (2012), and presented at NeurIPS (2023) following ISO (2022) standards [1].',
    '',
    '## References',
    '[1] Smith, A. Benchmark Standards, 2024.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.length, 0);
  assert.equal(res.trustScore, 100);
});

test('38. Non-partition metric split does not false-positive VC005, and Auto-Fix repairs LaTeX 100\\% accurate', () => {
  const doc = [
    'In our evaluation, the validation split achieved 88.2% accuracy while the test split reached 84.5% accuracy.',
    'Our classifier is 100\\% accurate on this benchmark [1].',
    '',
    '## References',
    '[1] Smith, A. Classifier Benchmarks, 2024.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.findings.filter((f) => f.id === 'VC005').length, 0);
  assert.equal(res.findings.filter((f) => f.id === 'VC006').length, 1);
  const { fixed, edits } = autoFixManuscript(doc);
  assert.equal(edits.length, 1);
  assert.ok(fixed.includes('high-accuracy'));
});

test('39. Same-author-year APA (2020a/2020b) do not collide, and mixed valid/future year (2020 title + 2029 pub) triggers VC004', () => {
  const doc = [
    'Scaling results (Kaplan et al., 2020a; Kaplan et al., 2020b) outperform speculative surveys [3].',
    '',
    '## References',
    'Kaplan, J. et al. (2020a). Scaling Laws Part 1. arXiv.',
    'Kaplan, J. et al. (2020b). Scaling Laws Part 2. arXiv.',
    '[3] Doe, J. Survey of 2020 Methods. Journal of Future AI, 2029.'
  ].join('\n');
  const res = analyzeManuscript(doc);
  assert.equal(res.stats.referencesListed, 3);
  const vc4 = res.findings.filter((f) => f.id === 'VC004');
  assert.equal(vc4.length, 1);
  assert.equal(vc4[0].location, 'Reference [3]');
});

test('40. generateVerifiedBibtex preserves et al. inside author field instead of splitting into title', () => {
  const flawed = PRESETS.find((p) => p.id === 'llm-draft-flaws');
  const bib = generateVerifiedBibtex(flawed.content);
  assert.ok(bib.includes('author = {Vaswani, A. et al.}'));
  assert.ok(bib.includes('title = {Attention Is All You Need}'));
});
