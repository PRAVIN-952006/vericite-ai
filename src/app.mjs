import {
  analyzeManuscript,
  auditBatch,
  autoFixManuscript,
  buildBatchCsv,
  buildMarkdownAuditReport,
  computeLineDiff,
  evaluateClaimSupport,
  generateVerifiedBibtex,
  tokenOverlapSimilarity
} from './engine.mjs';
import { PRESETS } from './presets.mjs';

const inputEl = document.getElementById('manuscript-input');
const annotatedViewEl = document.getElementById('annotated-view');
const btnModeEditEl = document.getElementById('btn-mode-edit');
const btnModeAnnotatedEl = document.getElementById('btn-mode-annotated');
const editorPaneEl = document.getElementById('editor-pane');
const editorMetaEl = document.getElementById('editor-meta');
const autofixBannerEl = document.getElementById('autofix-banner');
const presetButtonsEl = document.getElementById('preset-buttons');
const scoreNumberEl = document.getElementById('score-number');
const scoreGradeEl = document.getElementById('score-grade');
const gaugeArcEl = document.getElementById('gauge-arc');
const scoreHeadlineEl = document.getElementById('score-headline');
const scoreSubEl = document.getElementById('score-sub');
const statChipsEl = document.getElementById('stat-chips');
const pillarGridEl = document.getElementById('pillar-grid');
const findingsListEl = document.getElementById('findings-list');
const tabCountFindingsEl = document.getElementById('tab-count-findings');
const navBadgeFindingsEl = document.getElementById('nav-badge-findings');
const sidebarScoreEl = document.getElementById('sidebar-score');
const sidebarGradeEl = document.getElementById('sidebar-grade');
const sidebarPillarsEl = document.getElementById('sidebar-pillars');
const graphContainerEl = document.getElementById('graph-container');
const aiOutputEl = document.getElementById('ai-output');
const geminiKeyEl = document.getElementById('gemini-key');
const doiResultsEl = document.getElementById('doi-results');
const fileUploadEl = document.getElementById('file-upload');
const batchUploadEl = document.getElementById('batch-upload');
const batchSummaryEl = document.getElementById('batch-summary');
const batchTableWrapEl = document.getElementById('batch-table-wrap');
const themeToggleEl = document.getElementById('btn-theme-toggle');

let currentAnalysis = null;
let currentBatch = null;
let editorMode = 'edit';
const CIRCUMFERENCE = 2 * Math.PI * 50;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colorForScore(score) {
  if (score >= 85) return '#059669';
  if (score >= 60) return '#d97706';
  return '#dc2626';
}

function switchView(viewName) {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${viewName}`);
  });
}

function setEditorMode(mode) {
  editorMode = mode;
  const isAnnotated = mode === 'annotated';
  btnModeEditEl.classList.toggle('active', !isAnnotated);
  btnModeAnnotatedEl.classList.toggle('active', isAnnotated);
  inputEl.hidden = isAnnotated;
  annotatedViewEl.hidden = !isAnnotated;
  if (isAnnotated && currentAnalysis) {
    renderAnnotatedView(inputEl.value, currentAnalysis.findings);
  }
}

function renderAnnotatedView(text, findings) {
  if (!text) {
    annotatedViewEl.innerHTML = '<span class="muted">Paste or load a manuscript to inspect inline audit highlights.</span>';
    return;
  }
  const ranges = [];
  findings.forEach((f, idx) => {
    if (!f.snippet) return;
    const start = text.indexOf(f.snippet);
    if (start >= 0) {
      ranges.push({ start, end: start + f.snippet.length, finding: f, idx });
    }
  });
  ranges.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  const nonOverlapping = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      nonOverlapping.push(r);
      cursor = r.end;
    }
  }

  let html = '';
  let pos = 0;
  for (const r of nonOverlapping) {
    if (r.start > pos) {
      html += escapeHtml(text.slice(pos, r.start));
    }
    const label = `${r.finding.id} (${r.finding.severity}): ${r.finding.title}`;
    html += `<mark class="hl-mark hl-${escapeHtml(r.finding.severity)}" data-finding-idx="${r.idx}" title="${escapeHtml(label)}">${escapeHtml(text.slice(r.start, r.end))}</mark>`;
    pos = r.end;
  }
  if (pos < text.length) {
    html += escapeHtml(text.slice(pos));
  }
  annotatedViewEl.innerHTML = html;

  annotatedViewEl.querySelectorAll('.hl-mark[data-finding-idx]').forEach((mark) => {
    mark.addEventListener('click', () => {
      const card = findingsListEl.querySelector(`.finding-card[data-finding-idx="${mark.dataset.findingIdx}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('pulse');
        setTimeout(() => card.classList.remove('pulse'), 1100);
      }
    });
  });
}

function renderGraph(graph) {
  const claims = graph.claims;
  const refs = graph.refs;
  const rows = Math.max(claims.length, refs.length, 1);
  const height = Math.max(260, rows * 54 + 40);
  const width = 620;

  const statusColor = (st) => {
    if (st === 'GROUNDED') return '#10b981';
    if (st === 'UNUSED') return '#94a3b8';
    return '#f43f5e';
  };

  const claimPos = new Map();
  claims.forEach((c, i) => {
    claimPos.set(c.id, { x: 120, y: 44 + i * 52 });
  });
  const refPos = new Map();
  refs.forEach((r, i) => {
    refPos.set(r.id, { x: 500, y: 44 + i * 52 });
  });

  const edgeSvg = graph.edges
    .map((e) => {
      const a = claimPos.get(e.from);
      const b = refPos.get(e.to);
      if (!a || !b) return '';
      const col = e.status === 'GROUNDED' ? '#10b981' : '#f43f5e';
      const dash = e.status === 'GROUNDED' ? '' : 'stroke-dasharray="5,4"';
      return `<path d="M ${a.x + 80} ${a.y} C ${a.x + 170} ${a.y}, ${b.x - 170} ${b.y}, ${b.x - 80} ${b.y}" fill="none" stroke="${col}" stroke-width="2" ${dash} opacity="0.85" />`;
    })
    .join('');

  const claimSvg = claims
    .map((c) => {
      const p = claimPos.get(c.id);
      const col = statusColor(c.status);
      return `
        <g transform="translate(${p.x - 80}, ${p.y - 18})">
          <rect width="160" height="36" rx="8" fill="#1e293b" stroke="${col}" stroke-width="1.6"/>
          <text x="80" y="15" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">${escapeHtml(c.label)}</text>
          <text x="80" y="29" text-anchor="middle" fill="${col}" font-size="9" font-family="monospace">${escapeHtml(c.status)}</text>
        </g>`;
    })
    .join('');

  const refSvg = refs
    .map((r) => {
      const p = refPos.get(r.id);
      const col = statusColor(r.status);
      return `
        <g transform="translate(${p.x - 80}, ${p.y - 18})">
          <rect width="160" height="36" rx="8" fill="#1e293b" stroke="${col}" stroke-width="1.6"/>
          <text x="80" y="15" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="600">${escapeHtml(r.label)}</text>
          <text x="80" y="29" text-anchor="middle" fill="${col}" font-size="9" font-family="monospace">${escapeHtml(r.status)}</text>
        </g>`;
    })
    .join('');

  if (claims.length === 0 && refs.length === 0) {
    graphContainerEl.innerHTML = '<p class="muted">Add inline citations like <code>[1]</code> or <code>\\cite{key}</code> and a References section to visualize the claim-evidence graph.</p>';
    return;
  }

  graphContainerEl.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Claim to citation grounding graph">
      <text x="120" y="16" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">MANUSCRIPT CLAIMS</text>
      <text x="500" y="16" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">BIBLIOGRAPHY</text>
      ${edgeSvg}
      ${claimSvg}
      ${refSvg}
    </svg>`;
}

function jumpToSnippet(snippet, findingIdx) {
  if (!snippet) return;
  switchView('studio');
  if (editorMode === 'annotated') {
    const mark = annotatedViewEl.querySelector(`.hl-mark[data-finding-idx="${findingIdx}"]`);
    if (mark) {
      mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
  }
  setEditorMode('edit');
  const idx = inputEl.value.indexOf(snippet);
  if (idx >= 0) {
    inputEl.focus();
    inputEl.setSelectionRange(idx, idx + snippet.length);
  }
}

function render() {
  const text = inputEl.value;
  const res = analyzeManuscript(text);
  currentAnalysis = res;

  editorMetaEl.textContent = `${res.stats.sentences} sentences · ${res.stats.citationsUsed} cited · ${res.stats.referencesListed} refs`;
  scoreNumberEl.textContent = String(res.trustScore);
  scoreGradeEl.textContent = `Grade ${res.grade}`;
  sidebarScoreEl.textContent = String(res.trustScore);
  sidebarGradeEl.textContent = `Grade ${res.grade}`;
  navBadgeFindingsEl.textContent = String(res.findings.length);

  const color = colorForScore(res.trustScore);
  gaugeArcEl.style.stroke = color;
  gaugeArcEl.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - res.trustScore / 100));
  scoreGradeEl.style.color = color;
  sidebarGradeEl.style.color = color;
  sidebarScoreEl.style.color = color;

  if (res.findings.length === 0) {
    scoreHeadlineEl.textContent = 'Camera-Ready Integrity';
    scoreSubEl.textContent = 'Zero citation orphans, arithmetic drifts, or ungrounded quantitative claims detected.';
  } else if (res.stats.critical > 0) {
    scoreHeadlineEl.textContent = 'Critical Integrity Issues Found';
    scoreSubEl.textContent = 'Resolve orphaned citations, placeholder DOIs, or draft markers before peer review.';
  } else {
    scoreHeadlineEl.textContent = 'Minor Grounding Revisions Recommended';
    scoreSubEl.textContent = 'Tighten uncited metrics and scope superlative claims to your evaluation bounds.';
  }

  statChipsEl.innerHTML = `
    <span class="chip ${res.stats.critical ? 'crit' : 'ok'}">Critical: ${res.stats.critical}</span>
    <span class="chip ${res.stats.high ? 'high' : 'ok'}">High: ${res.stats.high}</span>
    <span class="chip">Medium: ${res.stats.medium}</span>
    <span class="chip">Low: ${res.stats.low}</span>
  `;

  const pillarNames = [
    ['Grounding', res.pillars.grounding],
    ['Citations', res.pillars.citations],
    ['Arithmetic', res.pillars.arithmetic],
    ['Rigor', res.pillars.rigor]
  ];
  pillarGridEl.innerHTML = pillarNames
    .map(([label, val]) => {
      const c = colorForScore(val);
      return `
        <div class="pillar-item">
          <div class="pillar-row"><span>${label}</span><span>${val}%</span></div>
          <div class="pillar-track"><div class="pillar-fill" style="width:${val}%;background:${c};"></div></div>
        </div>`;
    })
    .join('');

  sidebarPillarsEl.innerHTML = pillarNames
    .map(([label, val]) => `<div class="sp-row"><span>${label}</span><span style="color:${colorForScore(val)}">${val}%</span></div>`)
    .join('');

  tabCountFindingsEl.textContent = String(res.findings.length);

  if (res.findings.length === 0) {
    findingsListEl.innerHTML = `
      <div class="finding-card OK">
        <div class="finding-top">
          <span class="finding-title">All Deterministic Integrity Gates Passed</span>
          <span class="sev-pill sev-OK">PASS</span>
        </div>
        <p class="finding-fix">No orphaned citations, broken percentages, unverified placeholders, or uncited metrics found.</p>
      </div>`;
  } else {
    findingsListEl.innerHTML = res.findings
      .map(
        (f, idx) => `
      <div class="finding-card ${f.severity}" data-finding-idx="${idx}" title="Click to highlight in editor">
        <div class="finding-top">
          <span class="finding-title">${escapeHtml(f.id)} &middot; ${escapeHtml(f.title)}</span>
          <span class="sev-pill sev-${f.severity}">${escapeHtml(f.severity)} &middot; ${escapeHtml(f.location)}</span>
        </div>
        <div class="finding-evidence">${escapeHtml(f.evidence)}</div>
        <p class="finding-fix"><strong>Fix:</strong> ${escapeHtml(f.remediation)}</p>
      </div>`
      )
      .join('');

    findingsListEl.querySelectorAll('.finding-card[data-finding-idx]').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = Number(card.dataset.findingIdx);
        const f = res.findings[idx];
        if (f?.snippet) jumpToSnippet(f.snippet, idx);
      });
    });
  }

  if (editorMode === 'annotated') {
    renderAnnotatedView(text, res.findings);
  }
  renderGraph(res.graph);
}

function applyAutoFix() {
  switchView('studio');
  const beforeText = inputEl.value;
  const before = analyzeManuscript(beforeText);
  const { fixed, edits } = autoFixManuscript(beforeText);
  if (edits.length === 0) {
    autofixBannerEl.hidden = false;
    autofixBannerEl.innerHTML = '<strong>No automatic deterministic fixes needed.</strong> Remaining items (if any) require human-verified citations or data.';
    return;
  }
  const diff = computeLineDiff(beforeText, fixed);
  inputEl.value = fixed;
  render();
  const after = currentAnalysis;
  const diffHtml = diff.length
    ? `<div class="diff-box">${diff
        .map((d) => `<div class="diff-line ${d.type}">${d.type === 'del' ? '- ' : '+ '}L${d.line}: ${escapeHtml(d.text)}</div>`)
        .join('')}</div>`
    : '';
  autofixBannerEl.hidden = false;
  autofixBannerEl.innerHTML = `
    <strong>Auto-Fix applied ${edits.length} repair(s) &mdash; Trust Score ${before.trustScore} &rarr; ${after.trustScore} (Grade ${after.grade}):</strong>
    <ul>${edits.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>
    ${diffHtml}`;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function runAiReview() {
  const accessKey = geminiKeyEl.value.trim();
  const manuscript = inputEl.value.trim();
  if (!manuscript) {
    aiOutputEl.textContent = 'Paste a manuscript first to run AI Peer Review.';
    return;
  }

  const analysis = currentAnalysis || analyzeManuscript(manuscript);

  if (!accessKey) {
    const lines = [
      '=== Instant Peer-Review Rubric (Offline Mode — Add a Gemini key above for live LLM rewrites) ===',
      `Trust Score: ${analysis.trustScore}/100 (Grade ${analysis.grade})`,
      ''
    ];
    if (analysis.findings.length === 0) {
      lines.push('1. Overall Assessment: Ready for submission. All quantitative statements are either scoped to local experiments or anchored to listed references.');
      lines.push('2. Recommended Next Step: Click "Verify Live (Crossref)" to confirm external registry resolution.');
    } else {
      lines.push('Priority Revision Checklist:');
      analysis.findings.forEach((f, i) => {
        lines.push(`${i + 1}. [${f.severity} · ${f.id}] ${f.title} (${f.location})`);
        lines.push(`   Issue: ${f.evidence}`);
        lines.push(`   Suggested Action: ${f.remediation}`);
      });
    }
    aiOutputEl.textContent = lines.join('\n');
    return;
  }

  aiOutputEl.textContent = 'Contacting Gemini 2.5 Flash for deep semantic peer review...';
  try {
    const prompt = [
      'You are a strict, constructive academic peer reviewer.',
      'Review the following manuscript draft alongside these deterministic audit findings.',
      'Provide: (1) Top 3 substantive scientific or methodological weaknesses, (2) Exact hedged rewrites for any overclaimed or uncited sentences, and (3) A concise 1-paragraph peer-review decision.',
      '',
      `Deterministic Findings (${analysis.findings.length}):`,
      ...analysis.findings.map((f) => `- [${f.id}] ${f.title}: ${f.evidence}`),
      '',
      'Manuscript:',
      manuscript.slice(0, 6000)
    ].join('\n');

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(accessKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || `HTTP ${resp.status}`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response text returned.';
    aiOutputEl.textContent = text;
  } catch (err) {
    aiOutputEl.textContent = `Gemini error: ${err.message}\n\nTip: Clear the key box and click "Run AI Peer Review" to use the instant offline rubric.`;
  }
}

async function verifyCitationsLive() {
  switchView('crossref');

  const analysis = currentAnalysis || analyzeManuscript(inputEl.value);
  const refs = analysis.references || [];

  if (refs.length === 0) {
    doiResultsEl.innerHTML = '<p class="muted">No structured references detected. Add <code>[1] ...</code> or <code>\\bibitem{key} ...</code> under a References section.</p>';
    return;
  }

  doiResultsEl.innerHTML = `<p class="muted">Querying Crossref REST API for ${refs.length} reference(s) and running Claim-vs-Abstract alignment...</p>`;
  const cards = [];
  const resolvedByKey = new Map();

  for (const ref of refs) {
    const doiMatch = ref.raw.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
    if (doiMatch) {
      const doi = doiMatch[1].replace(/[.,;]$/, '');
      try {
        const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        if (!r.ok) {
          cards.push(`
            <div class="finding-card CRITICAL">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] DOI: ${escapeHtml(doi)}</span>
                <span class="sev-pill sev-CRITICAL">NOT FOUND (${r.status})</span>
              </div>
              <p class="finding-fix">Crossref could not resolve this DOI. It may be fabricated, mistyped, or unregistered.</p>
            </div>`);
        } else {
          const j = await r.json();
          const title = j?.message?.title?.[0] || 'Untitled work';
          const abstract = (j?.message?.abstract || '').replace(/<[^>]+>/g, ' ');
          const year = j?.message?.issued?.['date-parts']?.[0]?.[0] || 'n.d.';
          const publisher = j?.message?.publisher || 'Unknown publisher';
          resolvedByKey.set(ref.key, { title, abstract });
          cards.push(`
            <div class="finding-card OK">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] DOI Verified (${escapeHtml(year)})</span>
                <span class="sev-pill sev-OK">VERIFIED</span>
              </div>
              <div class="finding-evidence">${escapeHtml(title)}</div>
              <p class="finding-fix">DOI: ${escapeHtml(doi)} &middot; Publisher: ${escapeHtml(publisher)}</p>
            </div>`);
        }
      } catch (err) {
        cards.push(`<div class="finding-card HIGH"><div class="finding-top"><span class="finding-title">[${escapeHtml(ref.key)}]</span><span class="sev-pill sev-HIGH">NETWORK ERROR</span></div><p class="finding-fix">${escapeHtml(err.message)}</p></div>`);
      }
    } else {
      try {
        const r = await fetch(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(ref.raw)}&rows=1`);
        const j = await r.json();
        const item = j?.message?.items?.[0];
        if (!item) {
          cards.push(`
            <div class="finding-card CRITICAL">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] No Crossref Match</span>
                <span class="sev-pill sev-CRITICAL">UNVERIFIED</span>
              </div>
              <p class="finding-fix">No matching publication returned by Crossref bibliographic search.</p>
            </div>`);
        } else {
          const title = item.title?.[0] || 'Untitled';
          const abstract = (item.abstract || '').replace(/<[^>]+>/g, ' ');
          const sim = tokenOverlapSimilarity(ref.raw, title);
          const pct = Math.round(sim * 100);
          const sev = sim >= 0.45 ? 'OK' : 'HIGH';
          const badge = sim >= 0.45 ? `MATCH (${pct}% overlap)` : `LOW MATCH (${pct}% overlap)`;
          const matchedDoi = item.DOI || 'N/A';
          if (sim >= 0.45) {
            resolvedByKey.set(ref.key, { title, abstract });
          }
          cards.push(`
            <div class="finding-card ${sev}">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] Title Lookup</span>
                <span class="sev-pill sev-${sev}">${escapeHtml(badge)}</span>
              </div>
              <div class="finding-evidence">Closest Crossref hit: ${escapeHtml(title)}</div>
              <p class="finding-fix">${sim >= 0.45 ? `Suggested DOI: ${escapeHtml(matchedDoi)}` : 'Warning: Crossref top hit differs substantially from the cited text—verify this reference manually.'}</p>
            </div>`);
        }
      } catch (err) {
        cards.push(`<div class="finding-card HIGH"><div class="finding-top"><span class="finding-title">[${escapeHtml(ref.key)}]</span><span class="sev-pill sev-HIGH">NETWORK ERROR</span></div><p class="finding-fix">${escapeHtml(err.message)}</p></div>`);
      }
    }
  }

  const alignmentCards = [];
  for (const claim of analysis.citedClaims || []) {
    for (const k of claim.citeKeys) {
      const meta = resolvedByKey.get(k);
      if (!meta) continue;
      const align = evaluateClaimSupport(claim.sentence, meta.title, meta.abstract);
      if (align.status === 'UNSCORED') continue;
      const sev = align.status === 'ALIGNED' ? 'OK' : align.status === 'PARTIAL' ? 'MEDIUM' : 'CRITICAL';
      const detail =
        align.status === 'MISATTRIBUTED'
          ? '0 shared domain terms between claim and cited paper title/abstract — possible misattribution or hallucinated citation.'
          : `Shared domain terms (${align.overlapCount}): ${align.sharedTerms.join(', ')}`;
      alignmentCards.push(`
        <div class="finding-card ${sev}">
          <div class="finding-top">
            <span class="finding-title">Sentence ${claim.index} &rarr; [${escapeHtml(k)}]</span>
            <span class="sev-pill sev-${sev}">${escapeHtml(align.status)}</span>
          </div>
          <div class="finding-evidence">Claim: &ldquo;${escapeHtml(claim.sentence.slice(0, 120))}${claim.sentence.length > 120 ? '...' : ''}&rdquo;<br>Source: ${escapeHtml(meta.title)}</div>
          <p class="finding-fix">${escapeHtml(detail)}</p>
        </div>`);
    }
  }

  const alignSection = alignmentCards.length
    ? `<div class="alignment-header">Claim-vs-Source Semantic Alignment</div>${alignmentCards.join('')}`
    : '';
  doiResultsEl.innerHTML = cards.join('') + alignSection;
}

function renderBatch(items) {
  const batch = auditBatch(items);
  currentBatch = batch;
  const { summary, rows } = batch;
  batchSummaryEl.innerHTML = `
    <div class="kpi-box"><div class="kpi-label">Papers</div><div class="kpi-val">${summary.count}</div></div>
    <div class="kpi-box"><div class="kpi-label">Avg Score</div><div class="kpi-val" style="color:${colorForScore(summary.avgScore)}">${summary.avgScore}</div></div>
    <div class="kpi-box"><div class="kpi-label">Pass (&ge;80)</div><div class="kpi-val">${summary.passCount}/${summary.count} (${summary.passRate}%)</div></div>
    <div class="kpi-box"><div class="kpi-label">Critical Flags</div><div class="kpi-val" style="color:${summary.totalCritical ? '#dc2626' : '#059669'}">${summary.totalCritical}</div></div>`;

  const sorted = [...rows].sort((a, b) => a.trustScore - b.trustScore);
  batchTableWrapEl.innerHTML = `
    <table class="batch-table">
      <thead><tr><th>Manuscript</th><th>Score</th><th>Grade</th><th>Critical</th><th>High</th><th>Findings</th><th></th></tr></thead>
      <tbody>
        ${sorted.map((r, i) => `
          <tr>
            <td>${escapeHtml(r.name)}</td>
            <td style="font-family:var(--mono);color:${colorForScore(r.trustScore)}">${r.trustScore}</td>
            <td><span class="sev-pill ${r.trustScore >= 80 ? 'sev-OK' : r.critical ? 'sev-CRITICAL' : 'sev-HIGH'}">${escapeHtml(r.grade)}</span></td>
            <td>${r.critical}</td>
            <td>${r.high}</td>
            <td>${r.findingsCount}</td>
            <td><button class="btn btn-secondary batch-open-btn" type="button" data-batch-idx="${i}">Inspect</button></td>
          </tr>`).join('')}
      </tbody>
    </table>`;

  batchTableWrapEl.querySelectorAll('.batch-open-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = sorted[Number(btn.dataset.batchIdx)];
      if (!row) return;
      inputEl.value = row.content;
      autofixBannerEl.hidden = true;
      render();
      switchView('studio');
    });
  });
}

function loadUploadedFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    inputEl.value = String(reader.result || '');
    autofixBannerEl.hidden = true;
    render();
    switchView('studio');
  };
  reader.readAsText(file);
}

fileUploadEl.addEventListener('change', (e) => loadUploadedFile(e.target.files?.[0]));
editorPaneEl.addEventListener('dragover', (e) => {
  e.preventDefault();
  editorPaneEl.classList.add('dragover');
});
editorPaneEl.addEventListener('dragleave', () => editorPaneEl.classList.remove('dragover'));
editorPaneEl.addEventListener('drop', (e) => {
  e.preventDefault();
  editorPaneEl.classList.remove('dragover');
  loadUploadedFile(e.dataTransfer?.files?.[0]);
});

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

btnModeEditEl.addEventListener('click', () => setEditorMode('edit'));
btnModeAnnotatedEl.addEventListener('click', () => setEditorMode('annotated'));

themeToggleEl.addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  themeToggleEl.textContent = next === 'dark' ? 'Switch to Paper' : 'Switch to Dark';
});

document.getElementById('wf-step-1').addEventListener('click', () => {
  switchView('studio');
  setEditorMode('annotated');
});
document.getElementById('wf-step-2').addEventListener('click', verifyCitationsLive);
document.getElementById('wf-step-3').addEventListener('click', applyAutoFix);

PRESETS.forEach((preset, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `preset-btn${idx === 0 ? ' active' : ''}`;
  btn.innerHTML = `${escapeHtml(preset.name)} <span class="preset-badge">${escapeHtml(preset.badge)}</span>`;
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    inputEl.value = preset.content;
    autofixBannerEl.hidden = true;
    render();
    switchView('studio');
  });
  presetButtonsEl.appendChild(btn);
});

inputEl.addEventListener('input', () => {
  autofixBannerEl.hidden = true;
  render();
});
document.getElementById('btn-clear').addEventListener('click', () => {
  inputEl.value = '';
  autofixBannerEl.hidden = true;
  render();
});
document.getElementById('btn-autofix').addEventListener('click', applyAutoFix);
document.getElementById('btn-export-bib').addEventListener('click', () => {
  downloadFile('vericite_references.bib', generateVerifiedBibtex(inputEl.value), 'text/plain;charset=utf-8');
});
document.getElementById('btn-export-md').addEventListener('click', () => {
  const md = buildMarkdownAuditReport(currentAnalysis || analyzeManuscript(inputEl.value));
  downloadFile('vericite_audit_report.md', md, 'text/markdown;charset=utf-8');
});
document.getElementById('btn-load-sample-batch').addEventListener('click', () => {
  renderBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
});
batchUploadEl.addEventListener('change', async (e) => {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  const items = await Promise.all(files.map(async (f) => ({ name: f.name, content: await f.text() })));
  renderBatch(items);
});
document.getElementById('btn-export-batch-csv').addEventListener('click', () => {
  if (!currentBatch) {
    renderBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
  }
  downloadFile('vericite_classroom_audit.csv', buildBatchCsv(currentBatch), 'text/csv;charset=utf-8');
});
document.getElementById('btn-run-ai').addEventListener('click', runAiReview);
document.getElementById('btn-verify-dois').addEventListener('click', verifyCitationsLive);
document.getElementById('btn-verify-dois-view').addEventListener('click', verifyCitationsLive);

inputEl.value = PRESETS[0].content;
render();
