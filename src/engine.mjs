// VeriCite AI — Deterministic Claim Grounding, Citation Integrity & Numerical Consistency Engine
// Zero-dependency ES module usable in both browser and Node.js.

export const RULES = {
  VC001: {
    id: 'VC001',
    title: 'Uncited Quantitative Claim',
    severity: 'HIGH',
    weight: 18,
    category: 'Claim Grounding',
    summary: 'A sentence makes a concrete statistical, percentage, or benchmark claim without an inline citation.',
    remediation: 'Attach a verified inline citation ([Author, Year] or [1]) pointing to the primary dataset or paper.'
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
    remediation: 'Verify the exact paper title, authors, venue, and DOI against Crossref, arXiv, or DBLP.'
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
    summary: 'Unresolved marker (TBD, TODO, ??, [INSERT ...]) remains in the manuscript text.',
    remediation: 'Replace every placeholder with verified figures or remove incomplete sections prior to submission.'
  }
};

function splitSections(text) {
  const refHeaderRe = /(?:^|\n)#{0,3}\s*(?:References|Bibliography)\s*\n/i;
  const match = text.match(refHeaderRe);
  if (!match) {
    return { body: text, refsText: '' };
  }
  const idx = match.index;
  return {
    body: text.slice(0, idx),
    refsText: text.slice(idx + match[0].length)
  };
}

function parseReferences(refsText) {
  const refs = new Map();
  if (!refsText.trim()) return refs;
  const lines = refsText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const numMatch = line.match(/^\[(\d+)\]\s*(.+)$/);
    if (numMatch) {
      refs.set(numMatch[1], { key: numMatch[1], raw: numMatch[2] });
      continue;
    }
    const keyMatch = line.match(/^\[([A-Za-z][A-Za-z0-9_-]{1,30})\]\s*(.+)$/);
    if (keyMatch) {
      refs.set(keyMatch[1], { key: keyMatch[1], raw: keyMatch[2] });
    }
  }
  return refs;
}

function extractSentences(body) {
  return body
    .replace(/\r/g, '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15 && !s.startsWith('#'));
}

function gradeFromScore(score) {
  if (score >= 92) return 'A';
  if (score >= 80) return 'B';
  if (score >= 65) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

export function analyzeManuscript(rawText) {
  const input = String(rawText || '');
  const { body, refsText } = splitSections(input);
  const refs = parseReferences(refsText);
  const sentences = extractSentences(body);
  const findings = [];

  const addFinding = (ruleId, evidence, location) => {
    findings.push({
      ...RULES[ruleId],
      evidence,
      location
    });
  };

  const citedKeys = new Set();
  const citeRe = /\[(\d+|[A-Za-z][A-Za-z0-9_-]{1,30})\]/g;
  const claimNodes = [];
  const edges = [];

  sentences.forEach((sentence, idx) => {
    const sId = `S${idx + 1}`;
    const citesInSentence = [...sentence.matchAll(citeRe)].map((m) => m[1]);
    citesInSentence.forEach((k) => citedKeys.add(k));

    const placeholder = sentence.match(/\b(TBD|TODO|FIXME|\?\?|XX%|\[INSERT[^\]]*\])\b/i);
    if (placeholder) {
      addFinding('VC007', `Unresolved marker "${placeholder[0]}" in: "${sentence.slice(0, 95)}..."`, `Sentence ${idx + 1}`);
    }

    const overclaim = sentence.match(/\b(100%\s+(?:accurate|effective|guaranteed)|proves?\s+conclusively|first\s+ever|completely\s+eliminates|undisputed)\b/i);
    if (overclaim) {
      addFinding('VC006', `Unhedged claim "${overclaim[0]}" in: "${sentence.slice(0, 95)}..."`, `Sentence ${idx + 1}`);
    }

    const ratioMatch = sentence.match(/\b(\d+)\s+(?:of|out of)\s+(\d+)\s*\((\d+(?:\.\d+)?)%\)/i);
    if (ratioMatch) {
      const num = Number(ratioMatch[1]);
      const den = Number(ratioMatch[2]);
      const statedPct = Number(ratioMatch[3]);
      if (den > 0) {
        const expected = (num / den) * 100;
        if (Math.abs(expected - statedPct) > 0.6) {
          addFinding(
            'VC005',
            `Ratio ${num}/${den} equals ${expected.toFixed(1)}%, but text states ${statedPct}%`,
            `Sentence ${idx + 1}`
          );
        }
      }
    }

    if (/breakdown|split|composed of|consisting of|distributed/i.test(sentence)) {
      const pcts = [...sentence.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => Number(m[1]));
      if (pcts.length >= 2) {
        const total = pcts.reduce((a, b) => a + b, 0);
        if (Math.abs(total - 100) > 1.0) {
          addFinding(
            'VC005',
            `Percentage breakdown (${pcts.join('% + ')}%) sums to ${total.toFixed(1)}% instead of 100%`,
            `Sentence ${idx + 1}`
          );
        }
      }
    }

    const hasQuantClaim =
      /\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?x\s+(?:faster|higher|lower|more|less)\b|\bp\s*<\s*0\.\d+\b|\breduced\s+by\s+\d+|\boutperform(?:s|ed)\s+.+\s+by\s+\d+/i.test(
        sentence
      );
    const isSelfExperiment = /\b(our\s+(?:experiments?|evaluation|benchmark|study|results)|we\s+(?:measured|observed|found|evaluated))\b/i.test(sentence);

    if (hasQuantClaim && citesInSentence.length === 0 && !isSelfExperiment) {
      addFinding('VC001', `Uncited quantitative claim: "${sentence.slice(0, 105)}..."`, `Sentence ${idx + 1}`);
      claimNodes.push({ id: sId, label: `Claim ${idx + 1}`, kind: 'claim', status: 'UNCITED' });
    } else if (citesInSentence.length > 0) {
      const allValid = citesInSentence.every((k) => refs.has(k));
      claimNodes.push({ id: sId, label: `Claim ${idx + 1}`, kind: 'claim', status: allValid ? 'GROUNDED' : 'ORPHAN' });
      for (const k of citesInSentence) {
        edges.push({ from: sId, to: `REF:${k}`, status: refs.has(k) ? 'GROUNDED' : 'ORPHAN' });
      }
    }
  });

  for (const key of citedKeys) {
    if (!refs.has(key)) {
      addFinding('VC002', `Inline citation [${key}] has no matching entry in References`, `Citation [${key}]`);
    }
  }

  const refNodes = [];
  for (const [key, ref] of refs.entries()) {
    let refStatus = citedKeys.has(key) ? 'GROUNDED' : 'UNUSED';
    if (!citedKeys.has(key)) {
      addFinding('VC003', `Reference [${key}] is listed in bibliography but never cited in text`, `Reference [${key}]`);
    }

    const suspiciousDoi = /10\.0000\/|10\.1234\/|example\.com|placeholder|et al\.,\s*202[89]|203\d/i.test(ref.raw);
    const missingYear = !/\b(19|20)\d{2}\b/.test(ref.raw);
    if (suspiciousDoi || missingYear) {
      refStatus = 'SUSPICIOUS';
      addFinding(
        'VC004',
        `Reference [${key}] has ${suspiciousDoi ? 'placeholder/invalid DOI or future year' : 'missing publication year'}: "${ref.raw.slice(0, 85)}"`,
        `Reference [${key}]`
      );
    }

    refNodes.push({ id: `REF:${key}`, label: `[${key}]`, kind: 'ref', status: refStatus });
  }

  for (const key of citedKeys) {
    if (!refs.has(key)) {
      refNodes.push({ id: `REF:${key}`, label: `[${key}] Missing`, kind: 'ref', status: 'ORPHAN' });
    }
  }

  const penalty = findings.reduce((acc, f) => acc + f.weight, 0);
  const trustScore = Math.max(0, 100 - penalty);
  const grade = gradeFromScore(trustScore);

  return {
    trustScore,
    grade,
    findings,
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
      edges
    }
  };
}

export function generateVerifiedBibtex(rawText) {
  const { refsText } = splitSections(String(rawText || ''));
  const refs = parseReferences(refsText);
  const entries = [];

  for (const [key, ref] of refs.entries()) {
    const yearMatch = ref.raw.match(/\b((?:19|20)\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : 'n.d.';
    const doiMatch = ref.raw.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
    const cleanTitle = ref.raw.replace(/\s*\(?(?:19|20)\d{2}\)?\.?/g, '').slice(0, 90).trim();
    entries.push(
      `@misc{ref_${key.replace(/[^A-Za-z0-9]/g, '_')},\n` +
      `  title = {${cleanTitle}},\n` +
      `  year = {${year}},\n` +
      (doiMatch ? `  doi = {${doiMatch[1]}},\n` : '') +
      `  note = {Extracted by VeriCite AI}\n` +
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
