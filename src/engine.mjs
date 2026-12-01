// VeriCite AI — Deterministic Claim Grounding, Citation Integrity, Auto-Fix, Batch & Semantic Alignment Engine
// Zero-dependency ES module usable in both browser and Node.js.

export const RULES = {
  VC001: {
    id: 'VC001',
    title: 'Uncited Quantitative Claim',
    severity: 'HIGH',
    weight: 18,
    category: 'Claim Grounding',
    summary: 'A sentence makes a concrete statistical, percentage, or benchmark claim without an inline citation.',
    remediation: 'Attach a verified inline citation ([1], \\cite{key}, or (Author, Year)) pointing to the primary source.'
  },
  VC002: {
    id: 'VC002',
    title: 'Orphaned Inline Citation',
    severity: 'CRITICAL',
    weight: 24,
    category: 'Citation Integrity',
    summary: 'An inline citation key appears in the manuscript body but has no matching entry in the References section.',
    remediation: 'Add the missing reference entry with verified DOI/URL or remove the broken citation marker.'
  },
  VC003: {
    id: 'VC003',
    title: 'Unused Reference Entry',
    severity: 'LOW',
    weight: 6,
    category: 'Bibliography Hygiene',
    summary: 'A reference is listed in the bibliography but never cited anywhere in the manuscript body.',
    remediation: 'Either cite the source where its evidence is used or remove it to keep the bibliography clean.'
  },
  VC004: {
    id: 'VC004',
    title: 'Suspicious / Placeholder Citation Metadata',
    severity: 'CRITICAL',
    weight: 26,
    category: 'Hallucination Defense',
    summary: 'Reference contains a placeholder DOI, future/invalid year, or unverified template text commonly left by LLM drafts.',
    remediation: 'Verify the exact paper title, authors, venue, and DOI against Crossref, OpenAlex, or arXiv.'
  },
  VC005: {
    id: 'VC005',
    title: 'Arithmetic or Percentage Sum Mismatch',
    severity: 'HIGH',
    weight: 22,
    category: 'Numerical Consistency',
    summary: 'Reported breakdown percentages or ratio counts do not reconcile mathematically.',
    remediation: 'Recompute proportions from raw counts and state rounding conventions explicitly.'
  },
  VC006: {
    id: 'VC006',
    title: 'Unsupported Superlative / Overclaim',
    severity: 'MEDIUM',
    weight: 12,
    category: 'Scientific Rigor',
    summary: 'Manuscript asserts an absolute or unhedged superlative ("100% accurate", "proves conclusively", "first ever") without qualification.',
    remediation: 'Scope the claim to the tested dataset, confidence interval, and evaluation bounds.'
  },
  VC007: {
    id: 'VC007',
    title: 'Unresolved Draft Placeholder',
    severity: 'CRITICAL',
    weight: 25,
    category: 'Submission Readiness',
    summary: 'Unresolved marker (TBD, TODO, FIXME, ??, XX%, [INSERT ...]) remains in the manuscript text.',
    remediation: 'Replace every placeholder with verified figures or remove incomplete sections prior to submission.'
  }
};

export function splitSections(text) {
  const str = String(text || '');
  // Standalone .bib file detection
  if (/^\s*@[A-Za-z]+\s*\{/m.test(str) && !/(?:^|\n)#{1,3}\s+/m.test(str) && !/\\section\{/.test(str)) {
    return { body: '', refsText: str, header: '', refsOffset: 0 };
  }
  const refHeaderRe = /(?:^|\n)(?:#{0,3}\s*(?:References|Bibliography)|\\section\*?\{(?:References|Bibliography)\}|\\begin\{thebibliography\}(?:\{[^}]*\})?)\s*\n/i;
  const match = str.match(refHeaderRe);
  if (!match) {
    return { body: str, refsText: '', header: '', refsOffset: str.length };
  }
  const idx = match.index;
  const refsOffset = idx + match[0].length;
  return {
    body: str.slice(0, idx),
    refsText: str.slice(refsOffset),
    header: match[0],
    refsOffset
  };
}

function normalizeAuthorYearKey(surname, year) {
  return `${String(surname || '').toLowerCase().replace(/[^a-z]/g, '')}:${String(year || '').toLowerCase()}`;
}

const NON_AUTHOR_TOKENS = new Set([
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'jan', 'feb', 'mar', 'apr',
  'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'spring', 'summer',
  'fall', 'autumn', 'winter', 'iso', 'rfc', 'ieee', 'acm', 'neurips', 'icml',
  'iclr', 'cvpr', 'acl', 'emnlp', 'usenix', 'ccs', 'imagenet', 'coco', 'mnist',
  'cifar', 'table', 'figure', 'section', 'version', 'release', 'benchmark',
  'dataset', 'corpus', 'protocol', 'standard', 'workshop', 'conference'
]);

function isNonAuthorToken(token) {
  const s = String(token || '').trim();
  if (!s) return true;
  if (/^[A-Z]{2,}$/.test(s)) return true;
  return NON_AUTHOR_TOKENS.has(s.toLowerCase());
}

export function parseBibtexEntries(text) {
  const entries = new Map();
  const str = String(text || '');
  const entryRe = /@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,([\s\S]*?)(?=\n\s*@|\s*$)/g;
  for (const m of str.matchAll(entryRe)) {
    const type = m[1].toLowerCase();
    const key = m[2].trim();
    const body = m[3];
    const getField = (name) => {
      const fRe = new RegExp(`\\b${name}\\s*=\\s*(?:\\{([\\s\\S]*?)\\}|"([^"]*)"|(\\d+))`, 'i');
      const fm = body.match(fRe);
      return fm ? (fm[1] ?? fm[2] ?? fm[3] ?? '').replace(/\s+/g, ' ').trim() : '';
    };
    const author = getField('author');
    const title = getField('title');
    const year = getField('year');
    const doi = getField('doi');
    const journal = getField('journal') || getField('booktitle');
    const raw = [author, title, journal, year, doi ? `doi:${doi}` : ''].filter(Boolean).join('. ');
    entries.set(key, {
      key,
      raw: raw || body.slice(0, 120).trim(),
      format: 'bibtex',
      bibType: type,
      author,
      title,
      journal,
      year,
      doi,
      offset: m.index
    });
  }
  return entries;
}

export function parseReferences(refsText, baseOffset = 0) {
  const refs = new Map();
  if (!refsText || !refsText.trim()) return refs;

  if (/@[A-Za-z]+\s*\{/.test(refsText)) {
    const bibEntries = parseBibtexEntries(refsText);
    for (const [k, v] of bibEntries.entries()) {
      refs.set(k, { ...v, offset: baseOffset + v.offset });
    }
    if (refs.size > 0) return refs;
  }

  const cleaned = refsText.replace(/\\end\{thebibliography\}/gi, '');
  const lineRe = /[^\n]+/g;
  for (const lm of cleaned.matchAll(lineRe)) {
    const line = lm[0].trim();
    if (!line) continue;
    const lineOffset = baseOffset + lm.index;

    const bibitemMatch = line.match(/^\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}\s*(.+)$/);
    if (bibitemMatch) {
      const k = bibitemMatch[1].trim();
      refs.set(k, { key: k, raw: bibitemMatch[2], format: 'latex', offset: lineOffset, lineText: line });
      continue;
    }

    const numMatch = line.match(/^\[(\d+)\]\s*(.+)$/);
    if (numMatch) {
      refs.set(numMatch[1], { key: numMatch[1], raw: numMatch[2], format: 'md', offset: lineOffset, lineText: line });
      continue;
    }

    const dotNumMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (dotNumMatch) {
      refs.set(dotNumMatch[1], { key: dotNumMatch[1], raw: dotNumMatch[2], format: 'ieee-dot', offset: lineOffset, lineText: line });
      continue;
    }

    const keyMatch = line.match(/^\[([A-Za-z][A-Za-z0-9_-]{1,30})\]\s*(.+)$/);
    if (keyMatch) {
      refs.set(keyMatch[1], { key: keyMatch[1], raw: keyMatch[2], format: 'md', offset: lineOffset, lineText: line });
      continue;
    }

    // APA / Harvard author-year reference line: "Kaplan, J., ... (2020a)." or "Kaplan et al., 2020."
    const apaMatch = line.match(/^([A-Z][A-Za-z'-]{1,28})(?:,|\s+et\s+al\.|\s+&|\s+and)[\s\S]*?\(?((?:19|20)\d{2}[a-z]?)\)?/);
    if (apaMatch) {
      const displayKey = `${apaMatch[1]} ${apaMatch[2]}`;
      refs.set(displayKey, {
        key: displayKey,
        authorYearKey: normalizeAuthorYearKey(apaMatch[1], apaMatch[2]),
        raw: line,
        format: 'apa',
        offset: lineOffset,
        lineText: line
      });
    }
  }
  return refs;
}

function extractInlineCites(sentence) {
  const keys = [];
  let work = String(sentence || '');

  // 1. LaTeX \cite, \citep, \citet with 0, 1, or 2 optional [...] arguments
  const latexCiteRe = /\\cite[a-z]*(?:\[[^\]]*\])*\{([^}]+)\}/g;
  for (const m of work.matchAll(latexCiteRe)) {
    for (const part of m[1].split(',')) {
      const k = part.trim();
      if (k) keys.push({ key: k, raw: m[0], style: 'latex' });
    }
  }
  // Strip LaTeX cite commands so optional [see][p. 12] args are never misread as bracket citations
  work = work.replace(latexCiteRe, ' ');

  // 2. Strip Markdown links [label](url) so link labels are never misread as citations
  work = work.replace(/\[[^\]]+\]\([^)]+\)/g, ' ');

  // 3. Strip [INSERT ...] placeholders so VC007 placeholders aren't double-counted as VC002
  work = work.replace(/\[INSERT[^\]]*\]/gi, ' ');

  // 4. Bracket citations: [1], [1, 2], [1-3], [1–3], [Smith2024], [Author, 2020]
  const bracketRe = /\[([^\]]{1,45})\]/g;
  for (const m of work.matchAll(bracketRe)) {
    const inner = m[1].trim();
    if (/^\d+(?:\s*[-–]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–]\s*\d+)?)*$/.test(inner)) {
      for (const part of inner.split(',')) {
        const rangeMatch = part.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
        if (rangeMatch) {
          const a = Number(rangeMatch[1]);
          const b = Number(rangeMatch[2]);
          if (b >= a && b - a <= 20) {
            for (let n = a; n <= b; n += 1) keys.push({ key: String(n), raw: m[0], style: 'bracket' });
          }
        } else {
          keys.push({ key: part.trim(), raw: m[0], style: 'bracket' });
        }
      }
      continue;
    }
    if (/^[A-Za-z][A-Za-z0-9_-]{1,30}$/.test(inner)) {
      keys.push({ key: inner, raw: m[0], style: 'bracket' });
      continue;
    }
    const ayBracket = inner.match(/^([A-Z][A-Za-z'-]{1,28})(?:\s+et\s+al\.?)?,?\s+((?:19|20)\d{2}[a-z]?)$/);
    if (ayBracket && !isNonAuthorToken(ayBracket[1])) {
      keys.push({
        key: `${ayBracket[1]} ${ayBracket[2]}`,
        authorYearKey: normalizeAuthorYearKey(ayBracket[1], ayBracket[2]),
        raw: m[0],
        style: 'apa'
      });
    }
  }

  // 5. Parenthetical APA/Harvard citations: (Kaplan et al., 2020a; Hoffmann et al., 2022)
  const parenRe = /\(([^()]{4,140})\)/g;
  for (const m of work.matchAll(parenRe)) {
    const inner = m[1];
    const itemRe = /([A-Z][A-Za-z'-]{1,28})(?:\s+(?:et\s+al\.?|&\s+[A-Z][A-Za-z'-]+|and\s+[A-Z][A-Za-z'-]+))?,?\s+((?:19|20)\d{2}[a-z]?)/g;
    for (const im of inner.matchAll(itemRe)) {
      if (isNonAuthorToken(im[1])) continue;
      keys.push({
        key: `${im[1]} ${im[2]}`,
        authorYearKey: normalizeAuthorYearKey(im[1], im[2]),
        raw: m[0],
        style: 'apa'
      });
    }
  }

  // 6. Narrative APA citations: Kaplan et al. (2020), Smith and Jones (2021)
  const narrativeRe = /\b([A-Z][A-Za-z'-]{1,28})(?:\s+(?:et\s+al\.?|&\s+[A-Z][A-Za-z'-]+|and\s+[A-Z][A-Za-z'-]+))?\s*\(\s*((?:19|20)\d{2}[a-z]?)\s*\)/g;
  for (const nm of work.matchAll(narrativeRe)) {
    if (isNonAuthorToken(nm[1])) continue;
    keys.push({
      key: `${nm[1]} ${nm[2]}`,
      authorYearKey: normalizeAuthorYearKey(nm[1], nm[2]),
      raw: nm[0],
      style: 'apa'
    });
  }

  return keys;
}

const ABBREV_RE = /\b(?:et\s+al|Fig|Figs|Eq|Eqs|Sec|Dr|Prof|Mr|Mrs|Ms|vs|e\.g|i\.e|p|pp|No|Vol|al)\.$/i;

export function extractSentencesWithOffsets(body) {
  const str = String(body || '');
  const sentences = [];
  let start = 0;
  let i = 0;

  const pushSlice = (sIdx, eIdx) => {
    const raw = str.slice(sIdx, eIdx);
    const leadingWs = raw.match(/^\s*/)[0].length;
    const trimmed = raw.trim();
    const absStart = sIdx + leadingWs;
    if (
      trimmed.length > 15 &&
      !trimmed.startsWith('#') &&
      !trimmed.startsWith('\\begin') &&
      !trimmed.startsWith('\\end') &&
      !trimmed.startsWith('\\section')
    ) {
      sentences.push({ text: trimmed, start: absStart, end: absStart + trimmed.length });
    }
  };

  while (i < str.length) {
    if (str[i] === '\n') {
      pushSlice(start, i);
      start = i + 1;
      i += 1;
      continue;
    }
    if ((str[i] === '.' || str[i] === '!' || str[i] === '?') && (i + 1 === str.length || /\s/.test(str[i + 1]))) {
      const candidate = str.slice(start, i + 1);
      if (str[i] === '.' && ABBREV_RE.test(candidate)) {
        i += 1;
        continue;
      }
      pushSlice(start, i + 1);
      start = i + 1;
    }
    i += 1;
  }
  if (start < str.length) {
    pushSlice(start, str.length);
  }
  return sentences;
}

function gradeFromScore(score) {
  if (score >= 92) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

function resolveRefKey(citeObj, refs, authorYearIndex) {
  if (refs.has(citeObj.key)) return citeObj.key;
  if (citeObj.authorYearKey && authorYearIndex.has(citeObj.authorYearKey)) {
    return authorYearIndex.get(citeObj.authorYearKey);
  }
  return null;
}

export function analyzeManuscript(rawText) {
  const input = String(rawText || '');
  const { body, refsText, refsOffset } = splitSections(input);
  const refs = parseReferences(refsText, refsOffset);
  const authorYearIndex = new Map();
  for (const [k, ref] of refs.entries()) {
    if (ref.authorYearKey) {
      authorYearIndex.set(ref.authorYearKey, k);
    } else {
      const m = ref.raw.match(/^([A-Z][A-Za-z'-]{1,28})[\s\S]*?\b((?:19|20)\d{2})\b/);
      if (m) authorYearIndex.set(normalizeAuthorYearKey(m[1], m[2]), k);
    }
  }

  const sentences = extractSentencesWithOffsets(body);
  const findings = [];

  const addFinding = (ruleId, evidence, location, snippet = '', start = -1, end = -1) => {
    findings.push({
      ...RULES[ruleId],
      evidence,
      location,
      snippet,
      start,
      end
    });
  };

  const citedKeys = new Set();
  const orphanCiteMap = new Map();
  const claimNodes = [];
  const edges = [];
  const citedClaims = [];

  sentences.forEach((sObj, idx) => {
    const sentence = sObj.text;
    const sId = `S${idx + 1}`;
    const citesInSentence = extractInlineCites(sentence);
    const resolvedKeysInSentence = [];

    for (const c of citesInSentence) {
      const resolved = resolveRefKey(c, refs, authorYearIndex);
      const effectiveKey = resolved || c.key;
      citedKeys.add(effectiveKey);
      resolvedKeysInSentence.push(effectiveKey);
      if (!resolved && !orphanCiteMap.has(effectiveKey)) {
        const localIdx = sentence.indexOf(c.raw);
        const absStart = localIdx >= 0 ? sObj.start + localIdx : sObj.start;
        orphanCiteMap.set(effectiveKey, { raw: c.raw, start: absStart, end: absStart + c.raw.length });
      }
    }

    if (resolvedKeysInSentence.length > 0) {
      citedClaims.push({ id: sId, index: idx + 1, sentence, citeKeys: [...new Set(resolvedKeysInSentence)] });
    }

    // VC007: Unresolved draft placeholders (matches all occurrences per sentence, supports XX\%)
    const placeholderRe = /(?:\b(?:TBD|TODO|FIXME)\b|\bXX\\?%|\?\?|\[INSERT[^\]]*\])/gi;
    for (const placeholder of sentence.matchAll(placeholderRe)) {
      const absStart = sObj.start + placeholder.index;
      addFinding(
        'VC007',
        `Unresolved marker "${placeholder[0]}" in: "${sentence.slice(0, 95)}${sentence.length > 95 ? '...' : ''}"`,
        `Sentence ${idx + 1}`,
        placeholder[0],
        absStart,
        absStart + placeholder[0].length
      );
    }

    // VC006: Unhedged superlative / overclaim (supports LaTeX 100\%)
    const overclaim = sentence.match(/\b(100\\?%\s+(?:accurate|effective|guaranteed)|proves?\s+conclusively|first\s+ever|completely\s+eliminates|undisputed)\b/i);
    if (overclaim) {
      const absStart = sObj.start + overclaim.index;
      addFinding(
        'VC006',
        `Unhedged claim "${overclaim[0]}" in: "${sentence.slice(0, 95)}${sentence.length > 95 ? '...' : ''}"`,
        `Sentence ${idx + 1}`,
        overclaim[0],
        absStart,
        absStart + overclaim[0].length
      );
    }

    // VC005 (part 1): Ratio-to-percentage mismatch (supports LaTeX \%, slash, and noun ratios)
    const ratioRe = /\b(\d+)\s*(?:\/|\s+(?:of|out of)\s+)\s*(\d+)(?:\s+[A-Za-z][A-Za-z0-9_-]{1,20}){0,2}\s*\((\d+(?:\.\d+)?)\\?%\)/gi;
    for (const ratioMatch of sentence.matchAll(ratioRe)) {
      const num = Number(ratioMatch[1]);
      const den = Number(ratioMatch[2]);
      const statedPct = Number(ratioMatch[3]);
      if (den > 0 && num <= den) {
        const expected = (num / den) * 100;
        if (Math.abs(expected - statedPct) > 0.6) {
          const absStart = sObj.start + ratioMatch.index;
          addFinding(
            'VC005',
            `Ratio ${num}/${den} equals ${expected.toFixed(1)}%, but text states ${statedPct}%`,
            `Sentence ${idx + 1}`,
            ratioMatch[0],
            absStart,
            absStart + ratioMatch[0].length
          );
        }
      }
    }

    // VC005 (part 2): Breakdown percentage sum mismatch (supports LaTeX \%, excludes "95% CI" & independent metric splits)
    const isMetricComparison = /\b(?:accuracy|precision|recall|f1|auc|bleu|rouge|error\s+rate|latency|pass@\d+)\b/i.test(sentence);
    if (/\b(?:breakdown|split|composed of|consisting of|comprised|made up of|distributed)\b/i.test(sentence) && !isMetricComparison) {
      const strippedCi = sentence.replace(/\b\d+(?:\.\d+)?\\?%\s*(?:CI|confidence\s+interval)\b/gi, '');
      const pctMatches = [...strippedCi.matchAll(/(\d+(?:\.\d+)?)\\?%/g)];
      const pcts = pctMatches.map((m) => Number(m[1]));
      if (pcts.length >= 2) {
        const total = pcts.reduce((a, b) => a + b, 0);
        if (Math.abs(total - 100) > 1.0) {
          const firstPctStr = pctMatches[0][0];
          const localIdx = sentence.indexOf(firstPctStr);
          const absStart = localIdx >= 0 ? sObj.start + localIdx : sObj.start;
          addFinding(
            'VC005',
            `Percentage breakdown (${pcts.join('% + ')}%) sums to ${total.toFixed(1)}% instead of 100%`,
            `Sentence ${idx + 1}`,
            firstPctStr,
            absStart,
            absStart + firstPctStr.length
          );
        }
      }
    }

    // VC001: Uncited quantitative claim (supports LaTeX \%)
    const hasQuantClaim =
      /\b\d+(?:\.\d+)?\\?%|\b\d+(?:\.\d+)?x\s+(?:faster|higher|lower|more|less)\b|\bp\s*<\s*0\.\d+\b|\breduced\s+by\s+\d+|\boutperform(?:s|ed)\s+.+\s+by\s+\d+/i.test(
        sentence
      );
    const isSelfExperiment = /\b(our\s+(?:experiments?|evaluation|benchmark|study|results|cohort|dataset|data|sample|ablation|analysis|pipeline)|we\s+(?:measured|observed|found|evaluated|collected))\b/i.test(
      sentence
    );

    if (hasQuantClaim && resolvedKeysInSentence.length === 0 && !isSelfExperiment) {
      const snip = sentence.slice(0, 48);
      addFinding(
        'VC001',
        `Uncited quantitative claim: "${sentence.slice(0, 105)}${sentence.length > 105 ? '...' : ''}"`,
        `Sentence ${idx + 1}`,
        snip,
        sObj.start,
        sObj.start + snip.length
      );
      claimNodes.push({ id: sId, label: `Claim ${idx + 1}`, kind: 'claim', status: 'UNCITED' });
    } else if (resolvedKeysInSentence.length > 0) {
      const uniqueKeys = [...new Set(resolvedKeysInSentence)];
      const allValid = uniqueKeys.every((k) => refs.has(k));
      claimNodes.push({ id: sId, label: `Claim ${idx + 1}`, kind: 'claim', status: allValid ? 'GROUNDED' : 'ORPHAN' });
      for (const k of uniqueKeys) {
        edges.push({ from: sId, to: `REF:${k}`, status: refs.has(k) ? 'GROUNDED' : 'ORPHAN' });
      }
    }
  });

  // VC002: Orphaned inline citations
  for (const [key, info] of orphanCiteMap.entries()) {
    addFinding(
      'VC002',
      `Inline citation [${key}] has no matching entry in References`,
      `Citation [${key}]`,
      info.raw,
      info.start,
      info.end
    );
  }

  // VC003 & VC004: Bibliography checks
  const refNodes = [];
  for (const [key, ref] of refs.entries()) {
    let refStatus = citedKeys.has(key) ? 'GROUNDED' : 'UNUSED';
    const refSnip = ref.format === 'latex' ? `\\bibitem{${key}}` : ref.format === 'ieee-dot' ? `${key}.` : `[${key}]`;
    const refStart = typeof ref.offset === 'number' ? ref.offset : input.indexOf(refSnip);

    if (!citedKeys.has(key) && body.trim().length > 0) {
      addFinding(
        'VC003',
        `Reference [${key}] is listed in bibliography but never cited in text`,
        `Reference [${key}]`,
        refSnip,
        refStart,
        refStart >= 0 ? refStart + refSnip.length : -1
      );
    }

    // Strip arXiv IDs (e.g., arXiv:2401.12034) and DOIs before checking publication years dynamically
    const yearScanText = ref.raw.replace(/arXiv:\d{4}\.\d{4,5}(?:v\d+)?/gi, '').replace(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/g, '');
    const suspiciousDoi = /10\.0000\/|10\.1234\/|example\.com|placeholder/i.test(ref.raw);
    const maxValidYear = new Date().getFullYear() + 1;
    const years = [...yearScanText.matchAll(/\b((?:19|20)\d{2})[a-z]?\b/g)].map((m) => Number(m[1]));
    const missingYear = years.length === 0;
    const pubYear = years.length > 0 ? years[years.length - 1] : null;
    const futureYear = pubYear !== null && pubYear > maxValidYear;
    if (suspiciousDoi || futureYear || missingYear) {
      refStatus = 'SUSPICIOUS';
      const reason = suspiciousDoi || futureYear ? 'placeholder/invalid DOI or future year' : 'missing publication year';
      const snip = ref.raw.slice(0, 40);
      addFinding(
        'VC004',
        `Reference [${key}] has ${reason}: "${ref.raw.slice(0, 85)}"`,
        `Reference [${key}]`,
        snip,
        refStart,
        refStart >= 0 ? refStart + Math.min(40, (ref.lineText || ref.raw).length) : -1
      );
    }

    refNodes.push({ id: `REF:${key}`, label: `[${key}]`, kind: 'ref', status: refStatus });
  }

  for (const key of orphanCiteMap.keys()) {
    refNodes.push({ id: `REF:${key}`, label: `[${key}] Missing`, kind: 'ref', status: 'ORPHAN' });
  }

  const penalty = findings.reduce((acc, f) => acc + f.weight, 0);
  const trustScore = Math.max(0, 100 - penalty);
  const grade = gradeFromScore(trustScore);

  const pillars = {
    grounding: Math.max(0, 100 - findings.filter((f) => f.id === 'VC001').length * 25),
    citations: Math.max(0, 100 - findings.filter((f) => ['VC002', 'VC003', 'VC004'].includes(f.id)).length * 25),
    arithmetic: Math.max(0, 100 - findings.filter((f) => f.id === 'VC005').length * 35),
    rigor: Math.max(0, 100 - findings.filter((f) => ['VC006', 'VC007'].includes(f.id)).length * 30)
  };

  return {
    trustScore,
    grade,
    findings,
    pillars,
    citedClaims,
    references: [...refs.values()],
    stats: {
      sentences: sentences.length,
      citationsUsed: citedKeys.size,
      referencesListed: refs.size,
      critical: findings.filter((f) => f.severity === 'CRITICAL').length,
      high: findings.filter((f) => f.severity === 'HIGH').length,
      medium: findings.filter((f) => f.severity === 'MEDIUM').length,
      low: findings.filter((f) => f.severity === 'LOW').length
    },
    graph: {
      claims: claimNodes.slice(0, 8),
      refs: refNodes.slice(0, 8),
      totalClaims: claimNodes.length,
      totalRefs: refNodes.length,
      edges
    }
  };
}

export function autoFixManuscript(rawText) {
  let fixed = String(rawText || '');
  const edits = [];

  fixed = fixed.replace(
    /\b(\d+)(\s*(?:\/|\s+(?:of|out of)\s+)\s*)(\d+)((?:\s+[A-Za-z][A-Za-z0-9_-]{1,20}){0,2}\s*)\((\d+(?:\.\d+)?)(\\?%)\)/gi,
    (full, nStr, sep, dStr, noun, pctStr, pctSym) => {
      const num = Number(nStr);
      const den = Number(dStr);
      const stated = Number(pctStr);
      if (den > 0 && num <= den) {
        const exact = ((num / den) * 100).toFixed(1);
        if (Math.abs(Number(exact) - stated) > 0.6) {
          edits.push(`Corrected ratio ${num}/${den}: ${stated}% -> ${exact}% (VC005).`);
          return `${num}${sep}${den}${noun}(${exact}${pctSym})`;
        }
      }
      return full;
    }
  );

  const overclaimMap = [
    [/\bproves?\s+conclusively\b/gi, 'indicates within our evaluation'],
    [/\bcompletely\s+eliminates\b/gi, 'substantially reduces'],
    [/\b100\\?%\s+accurate\b/gi, 'high-accuracy'],
    [/\b100\\?%\s+effective\b/gi, 'highly effective'],
    [/\bfirst\s+ever\b/gi, 'to our knowledge, one of the first']
  ];
  for (const [re, repl] of overclaimMap) {
    if (re.test(fixed)) {
      fixed = fixed.replace(re, repl);
      edits.push(`Hedged absolute superlative -> "${repl}" (VC006).`);
    }
  }

  const { body, refsText, header } = splitSections(fixed);
  if (refsText && body.trim()) {
    const refs = parseReferences(refsText);
    const authorYearIndex = new Map();
    for (const [k, r] of refs.entries()) {
      if (r.authorYearKey) authorYearIndex.set(r.authorYearKey, k);
    }
    const cited = new Set();
    for (const sObj of extractSentencesWithOffsets(body)) {
      for (const c of extractInlineCites(sObj.text)) {
        const resolved = resolveRefKey(c, refs, authorYearIndex);
        cited.add(resolved || c.key);
      }
    }
    const keptLines = [];
    let removedCount = 0;
    for (const line of refsText.split(/\n/)) {
      const trimmed = line.trim();
      const m = trimmed.match(/^(?:\[(\d+|[A-Za-z][A-Za-z0-9_-]{1,30})\]|(\d+)\.\s+|\\bibitem(?:\[[^\]]*\])?\{([^}]+)\})/);
      if (m) {
        const key = (m[1] || m[2] || m[3]).trim();
        if (!cited.has(key)) {
          removedCount += 1;
          edits.push(`Removed unused bibliography entry [${key}] (VC003).`);
          continue;
        }
      }
      keptLines.push(line);
    }
    if (removedCount > 0) {
      fixed = body + header + keptLines.join('\n').replace(/^\n+/, '');
    }
  }

  return { fixed, edits };
}

export function computeLineDiff(beforeText, afterText) {
  const a = String(beforeText || '').split('\n');
  const b = String(afterText || '').split('\n');
  const diff = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i += 1;
      j += 1;
    } else if (i < a.length && !b.slice(j, j + 4).includes(a[i])) {
      diff.push({ type: 'del', line: i + 1, text: a[i] });
      i += 1;
    } else if (j < b.length) {
      diff.push({ type: 'add', line: j + 1, text: b[j] });
      j += 1;
    }
  }
  return diff;
}

export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function classifySemanticScore(similarity, hasAbstract) {
  const pct = Math.round(Math.max(0, Math.min(1, similarity)) * 100);
  if (!hasAbstract) {
    if (similarity >= 0.35) return { status: 'ALIGNED', scorePct: pct, mode: 'title-only' };
    return { status: 'TITLE-ONLY', scorePct: pct, mode: 'title-only' };
  }
  if (similarity >= 0.42) return { status: 'ALIGNED', scorePct: pct, mode: 'embedding' };
  if (similarity >= 0.26) return { status: 'PARTIAL', scorePct: pct, mode: 'embedding' };
  return { status: 'MISATTRIBUTED', scorePct: pct, mode: 'embedding' };
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'across', 'using',
  'based', 'over', 'study', 'paper', 'results', 'show', 'demonstrated', 'previous',
  'evaluations', 'strong', 'further', 'while', 'model', 'models', 'system', 'systems'
]);

function domainTokens(text) {
  return new Set(
    String(text || '')
      .replace(/<[^>]+>/g, ' ')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
  );
}

export function evaluateClaimSupport(claimSentence, paperTitle, paperAbstract = '') {
  const hasAbstract = Boolean(String(paperAbstract || '').trim());
  const claimTok = domainTokens(claimSentence);
  const srcTok = domainTokens(`${paperTitle || ''} ${paperAbstract || ''}`);
  if (claimTok.size === 0 || srcTok.size === 0) {
    return { status: 'UNSCORED', overlapCount: 0, sharedTerms: [], hasAbstract };
  }
  const shared = [];
  for (const w of claimTok) {
    if (srcTok.has(w)) shared.push(w);
  }
  if (shared.length >= 2) {
    return { status: 'ALIGNED', overlapCount: shared.length, sharedTerms: shared.slice(0, 6), hasAbstract };
  }
  if (shared.length === 1) {
    return { status: 'PARTIAL', overlapCount: 1, sharedTerms: shared, hasAbstract };
  }
  if (!hasAbstract) {
    return { status: 'TITLE-ONLY', overlapCount: 0, sharedTerms: [], hasAbstract: false };
  }
  return { status: 'MISATTRIBUTED', overlapCount: 0, sharedTerms: [], hasAbstract: true };
}

export function reconstructOpenAlexAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const words = [];
  for (const [token, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words[pos] = token;
    }
  }
  return words.filter(Boolean).join(' ');
}

export function tokenOverlapSimilarity(a, b) {
  const norm = (s) =>
    new Set(
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
    );
  const sa = norm(a);
  const sb = norm(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const w of sa) {
    if (sb.has(w)) inter += 1;
  }
  return inter / Math.min(sa.size, sb.size);
}

export function generateVerifiedBibtex(rawText) {
  const { refsText } = splitSections(String(rawText || ''));
  const refs = parseReferences(refsText);
  const entries = [];

  for (const [key, ref] of refs.entries()) {
    if (ref.format === 'bibtex') {
      entries.push(
        `@${ref.bibType || 'article'}{${key},\n` +
        (ref.author ? `  author = {${ref.author}},\n` : '') +
        (ref.title ? `  title = {${ref.title}},\n` : '') +
        (ref.journal ? `  journal = {${ref.journal}},\n` : '') +
        (ref.year ? `  year = {${ref.year}},\n` : '') +
        (ref.doi ? `  doi = {${ref.doi}},\n` : '') +
        `}`
      );
      continue;
    }
    const yearMatch = ref.raw.match(/\b((?:19|20)\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : 'n.d.';
    const doiMatch = ref.raw.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
    const doi = doiMatch ? doiMatch[1].replace(/[.,;]$/, '') : '';
    const withoutDoi = ref.raw.replace(/\bdoi:\s*10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/gi, '').trim();
    const protectedStr = withoutDoi
      .replace(/\bet\s+al\./gi, 'ET_AL_MARK.')
      .replace(/\b([A-Z])\.(?=\s+(?:[A-Z]\.|ET_AL_MARK|&|and\b))/g, '$1_INIT_DOT');
    const restore = (s) => s.replace(/ET_AL_MARK\.?/g, 'et al.').replace(/([A-Z])_INIT_DOT/g, '$1.');
    const parts = protectedStr.split(/\.\s+/).map((p) => restore(p.trim())).filter(Boolean);
    const author = parts.length >= 2 ? parts[0] : 'Unknown';
    const title = (parts.length >= 2 ? parts[1] : parts[0] || ref.raw).replace(/\s*\(?(?:19|20)\d{2}[a-z]?\)?\.?/g, '').trim();
    const venue = parts.length >= 3 ? parts.slice(2).join('. ').replace(/\s*\(?(?:19|20)\d{2}[a-z]?\)?\.?/g, '').trim() : '';

    entries.push(
      `@article{ref_${key.replace(/[^A-Za-z0-9]/g, '_')},\n` +
      `  author = {${author}},\n` +
      `  title = {${title}},\n` +
      (venue ? `  journal = {${venue}},\n` : '') +
      `  year = {${year}},\n` +
      (doi ? `  doi = {${doi}},\n` : '') +
      `  note = {Audited by VeriCite AI}\n` +
      `}`
    );
  }
  return entries.join('\n\n') || '% No structured references found to export.';
}

export function buildMarkdownAuditReport(analysis) {
  const lines = [
    '# VeriCite AI — Manuscript Integrity Report',
    '',
    `- **Trust Score:** ${analysis.trustScore}/100 (Grade **${analysis.grade}**)`,
    `- **Citations Used:** ${analysis.stats.citationsUsed} | **References Listed:** ${analysis.stats.referencesListed}`,
    `- **Findings:** ${analysis.findings.length} (${analysis.stats.critical} Critical, ${analysis.stats.high} High, ${analysis.stats.medium} Medium, ${analysis.stats.low} Low)`,
    '',
    '## Detailed Findings',
    ''
  ];

  if (analysis.findings.length === 0) {
    lines.push('No citation, arithmetic, or grounding issues detected.');
  } else {
    for (const f of analysis.findings) {
      lines.push(`- **[${f.id} · ${f.severity}] ${f.title}** (${f.location}): ${f.evidence}`);
      lines.push(`  - *Fix:* ${f.remediation}`);
    }
  }
  return lines.join('\n');
}

export function auditBatch(items) {
  const rows = (items || []).map((item, idx) => {
    const name = String(item?.name || `Paper_${idx + 1}.md`);
    const content = String(item?.content || '');
    const analysis = analyzeManuscript(content);
    return {
      name,
      content,
      trustScore: analysis.trustScore,
      grade: analysis.grade,
      critical: analysis.stats.critical,
      high: analysis.stats.high,
      medium: analysis.stats.medium,
      low: analysis.stats.low,
      findingsCount: analysis.findings.length,
      citationsUsed: analysis.stats.citationsUsed,
      referencesListed: analysis.stats.referencesListed,
      analysis
    };
  });

  const count = rows.length;
  const avgScore = count ? Math.round(rows.reduce((s, r) => s + r.trustScore, 0) / count) : 0;
  const passCount = rows.filter((r) => r.trustScore >= 80).length;
  const totalCritical = rows.reduce((s, r) => s + r.critical, 0);

  return {
    rows,
    summary: {
      count,
      avgScore,
      passCount,
      passRate: count ? Math.round((passCount / count) * 100) : 0,
      totalCritical
    }
  };
}

export function buildBatchCsv(batchResult) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Manuscript', 'TrustScore', 'Grade', 'Findings', 'Critical', 'High', 'Medium', 'Low', 'CitationsUsed', 'ReferencesListed'];
  const lines = [header.join(',')];
  for (const r of batchResult?.rows || []) {
    lines.push(
      [
        esc(r.name),
        r.trustScore,
        esc(r.grade),
        r.findingsCount,
        r.critical,
        r.high,
        r.medium,
        r.low,
        r.citationsUsed,
        r.referencesListed
      ].join(',')
    );
  }
  return lines.join('\n');
}
