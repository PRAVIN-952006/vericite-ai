import {
  analyzeManuscript,
  auditBatch,
  autoFixManuscript,
  buildBatchCsv,
  buildMarkdownAuditReport,
  computeLineDiff,
  evaluateClaimSupport,
  generateVerifiedBibtex,
  reconstructOpenAlexAbstract,
  tokenOverlapSimilarity
} from './engine.mjs';
import { PRESETS } from './presets.mjs';
import { scoreClaimSemantically } from './semantic.mjs';
import { extractPdfText } from './pdf.mjs';

const inputEl = document.getElementById('manuscript-input');
const annotatedViewEl = document.getElementById('annotated-view');
const btnModeEditEl = document.getElementById('btn-mode-edit');
const btnModeAnnotatedEl = document.getElementById('btn-mode-annotated');
const editorPaneEl = document.getElementById('editor-pane');
const editorMetaEl = document.getElementById('editor-meta');
const uploadStatusEl = document.getElementById('upload-status');
const autofixBannerEl = document.getElementById('autofix-banner');
const presetSelectEl = document.getElementById('preset-select');
const scoreNumberEl = document.getElementById('score-number');
const scoreGradeEl = document.getElementById('score-grade');
const gaugeArcEl = document.getElementById('gauge-arc');
const scoreHeadlineEl = document.getElementById('score-headline');
const scoreSubEl = document.getElementById('score-sub');
const pillarGridEl = document.getElementById('pillar-grid');
const findingsListEl = document.getElementById('findings-list');
const tabCountFindingsEl = document.getElementById('tab-count-findings');
const navBadgeFindingsEl = document.getElementById('nav-badge-findings');
const sidebarScoreEl = document.getElementById('sidebar-score');
const sidebarGradeEl = document.getElementById('sidebar-grade');
const sidebarSubEl = document.getElementById('sidebar-sub');
const graphContainerEl = document.getElementById('graph-container');
const graphTruncationNoteEl = document.getElementById('graph-truncation-note');
const aiOutputEl = document.getElementById('ai-output');
const geminiKeyEl = document.getElementById('gemini-key');
const doiResultsEl = document.getElementById('doi-results');
const neuralStatusEl = document.getElementById('neural-status');
const fileUploadEl = document.getElementById('file-upload');
const batchUploadEl = document.getElementById('batch-upload');
const batchSummaryEl = document.getElementById('batch-summary');
const batchTableWrapEl = document.getElementById('batch-table-wrap');
const themeToggleEl = document.getElementById('btn-theme-toggle');

let currentAnalysis = null;
let currentBatch = null;
let lastResolvedAbstracts = new Map();
let editorMode = 'edit';
const CIRCUMFERENCE = 2 * Math.PI * 50;
const CROSSREF_MAILTO = 'PRAVIN-952006@users.noreply.github.com';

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

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpenAlexWork(doi) {
  if (!doi) return null;
  try {
    const r = await fetchWithTimeout(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`, {}, 6000);
    if (!r.ok) return null;
    const data = await r.json();
    return {
      title: data?.title || 'Untitled work',
      year: data?.publication_year || 'n.d.',
      publisher: data?.primary_location?.source?.display_name || 'OpenAlex / DataCite',
      abstract: reconstructOpenAlexAbstract(data?.abstract_inverted_index)
    };
  } catch {
    return null;
  }
}

async function fetchOpenAlexAbstract(doi) {
  const work = await fetchOpenAlexWork(doi);
  return work?.abstract || '';
}

function switchView(viewName) {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle('active', isActive);
    if (isActive) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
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
    if (typeof f.start === 'number' && f.start >= 0 && f.end > f.start && f.end <= text.length) {
      ranges.push({ start: f.start, end: f.end, finding: f, idx });
    } else if (f.snippet) {
      const start = text.indexOf(f.snippet);
      if (start >= 0) ranges.push({ start, end: start + f.snippet.length, finding: f, idx });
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
    if (r.start > pos) html += escapeHtml(text.slice(pos, r.start));
    const label = `${r.finding.id} (${r.finding.severity}): ${r.finding.title}`;
    html += `<mark class="hl-mark hl-${escapeHtml(r.finding.severity)}" tabindex="0" role="button" data-finding-idx="${r.idx}" title="${escapeHtml(label)}">${escapeHtml(text.slice(r.start, r.end))}</mark>`;
    pos = r.end;
  }
  if (pos < text.length) html += escapeHtml(text.slice(pos));
  annotatedViewEl.innerHTML = html;

  const activateMark = (mark) => {
    const card = findingsListEl.querySelector(`.finding-card[data-finding-idx="${mark.dataset.findingIdx}"]`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('pulse');
      setTimeout(() => card.classList.remove('pulse'), 1100);
    }
  };

  annotatedViewEl.querySelectorAll('.hl-mark[data-finding-idx]').forEach((mark) => {
    mark.addEventListener('click', () => activateMark(mark));
    mark.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activateMark(mark);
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

  const truncParts = [];
  if (graph.totalClaims > claims.length) truncParts.push(`Showing ${claims.length} of ${graph.totalClaims} claims`);
  if (graph.totalRefs > refs.length) truncParts.push(`Showing ${refs.length} of ${graph.totalRefs} refs`);
  graphTruncationNoteEl.textContent = truncParts.join(' · ');

  const statusColor = (st) => {
    if (st === 'GROUNDED') return 'var(--green)';
    if (st === 'UNUSED') return 'var(--muted)';
    return 'var(--red)';
  };

  const claimPos = new Map();
  claims.forEach((c, i) => claimPos.set(c.id, { x: 120, y: 44 + i * 52 }));
  const refPos = new Map();
  refs.forEach((r, i) => refPos.set(r.id, { x: 500, y: 44 + i * 52 }));

  const edgeSvg = graph.edges
    .map((e) => {
      const a = claimPos.get(e.from);
      const b = refPos.get(e.to);
      if (!a || !b) return '';
      const col = e.status === 'GROUNDED' ? 'var(--green)' : 'var(--red)';
      const dash = e.status === 'GROUNDED' ? '' : 'stroke-dasharray="5,4"';
      return `<path d="M ${a.x + 80} ${a.y} C ${a.x + 170} ${a.y}, ${b.x - 170} ${b.y}, ${b.x - 80} ${b.y}" fill="none" stroke="${col}" stroke-width="2" ${dash} opacity="0.85" />`;
    })
    .join('');

  const nodeBox = (p, label, status) => {
    const col = statusColor(status);
    return `
      <g transform="translate(${p.x - 80}, ${p.y - 18})">
        <rect width="160" height="36" rx="8" fill="var(--surface)" stroke="${col}" stroke-width="1.6"/>
        <text x="80" y="15" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="600">${escapeHtml(label)}</text>
        <text x="80" y="29" text-anchor="middle" fill="${col}" font-size="9" font-family="monospace">${escapeHtml(status)}</text>
      </g>`;
  };

  if (claims.length === 0 && refs.length === 0) {
    graphContainerEl.innerHTML = '<p class="muted">Add inline citations like <code>[1]</code>, <code>\\cite{key}</code>, or <code>(Author, 2024)</code> and a References section to visualize the claim-evidence graph.</p>';
    return;
  }

  graphContainerEl.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Claim to citation grounding graph">
      <text x="120" y="16" text-anchor="middle" fill="var(--muted)" font-size="10" font-family="monospace">MANUSCRIPT CLAIMS</text>
      <text x="500" y="16" text-anchor="middle" fill="var(--muted)" font-size="10" font-family="monospace">BIBLIOGRAPHY</text>
      ${edgeSvg}
      ${claims.map((c) => nodeBox(claimPos.get(c.id), c.label, c.status)).join('')}
      ${refs.map((r) => nodeBox(refPos.get(r.id), r.label, r.status)).join('')}
    </svg>`;
}

function jumpToFinding(finding, findingIdx) {
  if (!finding) return;
  switchView('studio');
  if (editorMode === 'annotated') {
    const mark = annotatedViewEl.querySelector(`.hl-mark[data-finding-idx="${findingIdx}"]`);
    if (mark) {
      mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      mark.focus();
      return;
    }
  }
  setEditorMode('edit');
  if (typeof finding.start === 'number' && finding.start >= 0 && finding.end > finding.start) {
    inputEl.focus();
    inputEl.setSelectionRange(finding.start, finding.end);
    return;
  }
  if (finding.snippet) {
    const idx = inputEl.value.indexOf(finding.snippet);
    if (idx >= 0) {
      inputEl.focus();
      inputEl.setSelectionRange(idx, idx + finding.snippet.length);
    }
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
  const arcScore = res.trustScore === 0 ? 4 : res.trustScore;
  gaugeArcEl.style.stroke = color;
  gaugeArcEl.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - arcScore / 100));
  scoreGradeEl.style.color = color;
  sidebarGradeEl.style.color = color;
  sidebarScoreEl.style.color = color;
  sidebarSubEl.textContent = res.findings.length === 0 ? 'All integrity gates passed' : `${res.findings.length} finding(s) · ${res.stats.critical} critical`;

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
      <div class="finding-card ${f.severity}" tabindex="0" role="button" data-finding-idx="${idx}" title="Jump to location in manuscript">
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
      const activate = () => {
        const idx = Number(card.dataset.findingIdx);
        jumpToFinding(res.findings[idx], idx);
      };
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
    });
  }

  if (editorMode === 'annotated') renderAnnotatedView(text, res.findings);
  renderGraph(res.graph);
}

function applyAutoFix() {
  switchView('studio');
  const beforeText = inputEl.value;
  const before = analyzeManuscript(beforeText);
  const { fixed, edits } = autoFixManuscript(beforeText);
  if (edits.length === 0) {
    autofixBannerEl.hidden = false;
    autofixBannerEl.innerHTML = '<strong>No automatic deterministic fixes needed.</strong> Remaining items require human-verified citations or data.';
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

function renderStructuredReview(parsed) {
  const weaknessesHtml = (parsed.weaknesses || []).map((w) => `<li>${escapeHtml(w)}</li>`).join('');
  const rewrites = parsed.rewrites || [];
  const rewritesHtml = rewrites
    .map(
      (rw, idx) => `
      <div class="rewrite-card">
        <div class="rewrite-label">Suggested Rewrite #${idx + 1} &mdash; ${escapeHtml(rw.reason || 'Hedge & ground claim')}</div>
        <p class="rewrite-orig">- ${escapeHtml(rw.original || '')}</p>
        <p class="rewrite-new">+ ${escapeHtml(rw.rewritten || '')}</p>
        <button class="btn btn-accent btn-sm btn-apply-rewrite" type="button" data-rw-idx="${idx}">Apply Rewrite to Manuscript</button>
      </div>`
    )
    .join('');

  aiOutputEl.innerHTML = `
    <p><strong>Peer Review Summary:</strong> ${escapeHtml(parsed.summary || '')}</p>
    ${weaknessesHtml ? `<strong>Key Weaknesses:</strong><ul>${weaknessesHtml}</ul>` : ''}
    ${rewritesHtml}`;

  aiOutputEl.querySelectorAll('.btn-apply-rewrite').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rw = rewrites[Number(btn.dataset.rwIdx)];
      if (!rw?.original || !rw?.rewritten) return;
      const exact = inputEl.value.includes(rw.original);
      const trimmed = rw.original.trim();
      if (exact) {
        inputEl.value = inputEl.value.replace(rw.original, rw.rewritten);
        render();
        btn.textContent = 'Applied ✓';
        btn.disabled = true;
      } else if (trimmed && inputEl.value.includes(trimmed)) {
        inputEl.value = inputEl.value.replace(trimmed, rw.rewritten.trim());
        render();
        btn.textContent = 'Applied ✓';
        btn.disabled = true;
      } else {
        btn.textContent = 'Snippet edited — copy manually';
      }
    });
  });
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
      '=== Instant Peer-Review Rubric (Offline Mode — Add a Gemini key above for 1-click JSON rewrites) ===',
      `Trust Score: ${analysis.trustScore}/100 (Grade ${analysis.grade})`,
      ''
    ];
    if (analysis.findings.length === 0) {
      lines.push('1. Overall Assessment: Ready for submission. All quantitative statements are scoped or anchored to listed references.');
      lines.push('2. Recommended Next Step: Run "Verify Live (Crossref + AI)" for local neural Claim-vs-Abstract verification.');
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

  aiOutputEl.textContent = 'Contacting Gemini 2.5 Flash with resolved Crossref/OpenAlex context...';
  const abstractContext = [...lastResolvedAbstracts.entries()]
    .map(([k, v]) => `[${k}] ${v.title}: ${(v.abstract || 'No abstract').slice(0, 400)}`)
    .join('\n');

  try {
    const prompt = [
      'You are a strict academic peer reviewer. Return ONLY valid JSON (no markdown fences) with this exact schema:',
      '{"summary": "1 concise paragraph", "weaknesses": ["..."], "rewrites": [{"original": "exact verbatim sentence from manuscript", "rewritten": "improved hedged sentence", "reason": "short reason"}]}',
      '',
      `Deterministic Findings (${analysis.findings.length}):`,
      ...analysis.findings.map((f) => `- [${f.id}] ${f.title}: ${f.evidence}`),
      abstractContext ? `\nResolved Citation Abstracts:\n${abstractContext}` : '',
      '\nManuscript:\n' + manuscript.slice(0, 8000)
    ].join('\n');

    const resp = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(accessKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      },
      20000
    );
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || `HTTP ${resp.status}`);
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      renderStructuredReview(parsed);
    } else {
      aiOutputEl.textContent = rawText || 'No response text returned.';
    }
  } catch (err) {
    aiOutputEl.textContent = `Gemini error: ${err.message}\n\nTip: Clear the key box and click "Run AI Peer Review" to use the instant offline rubric.`;
  }
}

async function verifyCitationsLive() {
  switchView('crossref');

  const analysis = currentAnalysis || analyzeManuscript(inputEl.value);
  const refs = analysis.references || [];

  if (refs.length === 0) {
    doiResultsEl.innerHTML = '<p class="muted">No structured references detected. Add <code>[1] ...</code>, <code>1. ...</code>, APA lines, or <code>\\bibitem{key} ...</code> under a References section.</p>';
    return;
  }

  doiResultsEl.innerHTML = `<p class="muted">Querying Crossref &amp; OpenAlex for ${refs.length} reference(s) and scoring Claim-vs-Abstract alignment...</p>`;
  const cards = [];
  const resolvedByKey = new Map();

  for (const ref of refs) {
    const doiMatch = ref.raw.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
    if (doiMatch) {
      const doi = doiMatch[1].replace(/[.,;]$/, '');
      try {
        const r = await fetchWithTimeout(`https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=${CROSSREF_MAILTO}`);
        if (!r.ok) {
          const oa = await fetchOpenAlexWork(doi);
          if (oa) {
            resolvedByKey.set(ref.key, { title: oa.title, abstract: oa.abstract, absSource: oa.abstract ? 'OpenAlex' : '' });
            cards.push(`
              <div class="finding-card OK">
                <div class="finding-top">
                  <span class="finding-title">[${escapeHtml(ref.key)}] DOI Verified via OpenAlex (${escapeHtml(oa.year)})</span>
                  <span class="sev-pill sev-OK">VERIFIED${oa.abstract ? ' · OpenAlex ABS' : ''}</span>
                </div>
                <div class="finding-evidence">${escapeHtml(oa.title)}</div>
                <p class="finding-fix">DOI: ${escapeHtml(doi)} &middot; Source: ${escapeHtml(oa.publisher)}</p>
              </div>`);
          } else {
            cards.push(`
              <div class="finding-card CRITICAL">
                <div class="finding-top">
                  <span class="finding-title">[${escapeHtml(ref.key)}] DOI: ${escapeHtml(doi)}</span>
                  <span class="sev-pill sev-CRITICAL">NOT FOUND (${r.status})</span>
                </div>
                <p class="finding-fix">Neither Crossref nor OpenAlex could resolve this DOI. It may be fabricated, mistyped, or unregistered.</p>
              </div>`);
          }
        } else {
          const j = await r.json();
          const title = j?.message?.title?.[0] || 'Untitled work';
          let abstract = (j?.message?.abstract || '').replace(/<[^>]+>/g, ' ').trim();
          let absSource = abstract ? 'Crossref' : '';
          if (!abstract) {
            abstract = await fetchOpenAlexAbstract(doi);
            if (abstract) absSource = 'OpenAlex';
          }
          const year = j?.message?.issued?.['date-parts']?.[0]?.[0] || 'n.d.';
          const publisher = j?.message?.publisher || 'Unknown publisher';
          resolvedByKey.set(ref.key, { title, abstract, absSource });
          cards.push(`
            <div class="finding-card OK">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] DOI Verified (${escapeHtml(year)})</span>
                <span class="sev-pill sev-OK">VERIFIED${absSource ? ` · ${absSource} ABS` : ''}</span>
              </div>
              <div class="finding-evidence">${escapeHtml(title)}</div>
              <p class="finding-fix">DOI: ${escapeHtml(doi)} &middot; Publisher: ${escapeHtml(publisher)}</p>
            </div>`);
        }
      } catch (err) {
        const msg = err.name === 'AbortError' ? 'Request timed out after 8s' : err.message;
        cards.push(`<div class="finding-card HIGH"><div class="finding-top"><span class="finding-title">[${escapeHtml(ref.key)}]</span><span class="sev-pill sev-HIGH">NETWORK ERROR</span></div><p class="finding-fix">${escapeHtml(msg)}</p></div>`);
      }
    } else {
      try {
        const r = await fetchWithTimeout(
          `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(ref.raw)}&rows=1&mailto=${CROSSREF_MAILTO}`
        );
        if (!r.ok) {
          cards.push(`<div class="finding-card HIGH"><div class="finding-top"><span class="finding-title">[${escapeHtml(ref.key)}] Crossref HTTP ${r.status}</span><span class="sev-pill sev-HIGH">API ERROR</span></div><p class="finding-fix">Crossref returned HTTP ${r.status}. Retry shortly.</p></div>`);
          continue;
        }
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
          let abstract = (item.abstract || '').replace(/<[^>]+>/g, ' ').trim();
          let absSource = abstract ? 'Crossref' : '';
          const matchedDoi = item.DOI || '';
          const sim = tokenOverlapSimilarity(ref.raw, title);
          const pct = Math.round(sim * 100);
          const sev = sim >= 0.45 ? 'OK' : 'HIGH';
          const badge = sim >= 0.45 ? `MATCH (${pct}% overlap)` : `LOW MATCH (${pct}% overlap)`;
          if (sim >= 0.45) {
            if (!abstract && matchedDoi) {
              abstract = await fetchOpenAlexAbstract(matchedDoi);
              if (abstract) absSource = 'OpenAlex';
            }
            resolvedByKey.set(ref.key, { title, abstract, absSource });
          }
          cards.push(`
            <div class="finding-card ${sev}">
              <div class="finding-top">
                <span class="finding-title">[${escapeHtml(ref.key)}] Title Lookup</span>
                <span class="sev-pill sev-${sev}">${escapeHtml(badge)}</span>
              </div>
              <div class="finding-evidence">Closest Crossref hit: ${escapeHtml(title)}</div>
              <p class="finding-fix">${sim >= 0.45 ? `Suggested DOI: ${escapeHtml(matchedDoi || 'N/A')}${absSource ? ` · Abstract via ${absSource}` : ''}` : 'Warning: Crossref top hit differs substantially from the cited text—verify manually.'}</p>
            </div>`);
        }
      } catch (err) {
        const msg = err.name === 'AbortError' ? 'Request timed out after 8s' : err.message;
        cards.push(`<div class="finding-card HIGH"><div class="finding-top"><span class="finding-title">[${escapeHtml(ref.key)}]</span><span class="sev-pill sev-HIGH">NETWORK ERROR</span></div><p class="finding-fix">${escapeHtml(msg)}</p></div>`);
      }
    }
  }

  lastResolvedAbstracts = resolvedByKey;

  // Claim-vs-Abstract Verification (Zero-Key Local Neural Embeddings with Lexical Fallback)
  const alignmentCards = [];
  for (const claim of analysis.citedClaims || []) {
    for (const k of claim.citeKeys) {
      const meta = resolvedByKey.get(k);
      if (!meta) continue;

      const neural = await scoreClaimSemantically(claim.sentence, meta.title, meta.abstract, (msg) => {
        neuralStatusEl.textContent = msg;
      });

      if (neural) {
        const sev =
          neural.status === 'ALIGNED' ? 'OK' :
          neural.status === 'MISATTRIBUTED' ? 'CRITICAL' : 'MEDIUM';
        const detail =
          neural.status === 'TITLE-ONLY'
            ? `Neural cosine ${neural.cosine} (${neural.scorePct}%) on title only (no abstract returned by Crossref/OpenAlex) — manual verification recommended.`
            : `Local MiniLM-L6-v2 cosine similarity: ${neural.cosine} (${neural.scorePct}%) against ${meta.absSource || 'source'} abstract.`;
        alignmentCards.push(`
          <div class="finding-card ${sev}">
            <div class="finding-top">
              <span class="finding-title">Sentence ${claim.index} &rarr; [${escapeHtml(k)}]</span>
              <span class="sev-pill sev-${sev}">${escapeHtml(neural.status)} · ${neural.scorePct}% NEURAL</span>
            </div>
            <div class="finding-evidence">Claim: &ldquo;${escapeHtml(claim.sentence.slice(0, 120))}${claim.sentence.length > 120 ? '...' : ''}&rdquo;<br>Source: ${escapeHtml(meta.title)}</div>
            <p class="finding-fix">${escapeHtml(detail)}</p>
          </div>`);
      } else {
        const lex = evaluateClaimSupport(claim.sentence, meta.title, meta.abstract);
        if (lex.status === 'UNSCORED') continue;
        const sev =
          lex.status === 'ALIGNED' ? 'OK' :
          lex.status === 'MISATTRIBUTED' ? 'CRITICAL' : 'MEDIUM';
        const detail =
          lex.status === 'TITLE-ONLY'
            ? 'No abstract returned by Crossref/OpenAlex — title-only lexical check found 0 exact term overlaps; verify manually.'
            : lex.status === 'MISATTRIBUTED'
              ? '0 shared domain terms between claim and resolved abstract — possible misattribution.'
              : `Lexical fallback (${lex.overlapCount} shared terms): ${lex.sharedTerms.join(', ')}`;
        alignmentCards.push(`
          <div class="finding-card ${sev}">
            <div class="finding-top">
              <span class="finding-title">Sentence ${claim.index} &rarr; [${escapeHtml(k)}]</span>
              <span class="sev-pill sev-${sev}">${escapeHtml(lex.status)}</span>
            </div>
            <div class="finding-evidence">Claim: &ldquo;${escapeHtml(claim.sentence.slice(0, 120))}${claim.sentence.length > 120 ? '...' : ''}&rdquo;<br>Source: ${escapeHtml(meta.title)}</div>
            <p class="finding-fix">${escapeHtml(detail)}</p>
          </div>`);
      }
    }
  }

  const alignSection = alignmentCards.length
    ? `<div class="alignment-header">Claim-vs-Abstract Semantic Alignment</div>${alignmentCards.join('')}`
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
    <div class="kpi-box"><div class="kpi-label">Critical Flags</div><div class="kpi-val" style="color:${summary.totalCritical ? 'var(--red)' : 'var(--green)'}">${summary.totalCritical}</div></div>`;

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

async function readAnyFile(file) {
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    return extractPdfText(file);
  }
  return file.text();
}

async function loadUploadedFile(file) {
  if (!file) return;
  uploadStatusEl.textContent = `Reading ${file.name}...`;
  try {
    const content = await readAnyFile(file);
    if (!content.trim() && (/\.pdf$/i.test(file.name) || file.type === 'application/pdf')) {
      uploadStatusEl.textContent = `No embedded text found in ${file.name} — scanned image-only PDFs require OCR.`;
      return;
    }
    inputEl.value = content;
    autofixBannerEl.hidden = true;
    uploadStatusEl.textContent = `Loaded ${file.name} (${content.length.toLocaleString()} chars)`;
    render();
    switchView('studio');
  } catch (err) {
    uploadStatusEl.textContent = `Could not read ${file.name}: ${err.message}`;
  }
}

document.getElementById('btn-upload-file').addEventListener('click', () => fileUploadEl.click());
document.getElementById('btn-upload-batch').addEventListener('click', () => batchUploadEl.click());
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

PRESETS.forEach((preset, idx) => {
  const opt = document.createElement('option');
  opt.value = String(idx);
  opt.textContent = `${preset.name} (${preset.badge})`;
  presetSelectEl.appendChild(opt);
});
presetSelectEl.addEventListener('change', () => {
  const preset = PRESETS[Number(presetSelectEl.value)];
  if (!preset) return;
  inputEl.value = preset.content;
  autofixBannerEl.hidden = true;
  render();
  switchView('studio');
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
document.getElementById('btn-print-pdf').addEventListener('click', () => window.print());
document.getElementById('btn-load-sample-batch').addEventListener('click', () => {
  renderBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
});
batchUploadEl.addEventListener('change', async (e) => {
  const files = [...(e.target.files || [])];
  if (!files.length) return;
  batchTableWrapEl.innerHTML = `<p class="muted">Parsing ${files.length} uploaded file(s)...</p>`;
  const items = await Promise.all(
    files.map(async (f) => ({ name: f.name, content: await readAnyFile(f) }))
  );
  renderBatch(items);
});
document.getElementById('btn-export-batch-csv').addEventListener('click', () => {
  if (!currentBatch) renderBatch(PRESETS.map((p) => ({ name: p.name, content: p.content })));
  downloadFile('vericite_classroom_audit.csv', buildBatchCsv(currentBatch), 'text/csv;charset=utf-8');
});
document.getElementById('btn-run-ai').addEventListener('click', runAiReview);
document.getElementById('btn-verify-dois').addEventListener('click', verifyCitationsLive);
document.getElementById('btn-verify-dois-view').addEventListener('click', verifyCitationsLive);

inputEl.value = PRESETS[0].content;
render();
