import {
  analyzeManuscript,
  buildMarkdownAuditReport,
  generateVerifiedBibtex
} from './engine.mjs';
import { PRESETS } from './presets.mjs';

const inputEl = document.getElementById('manuscript-input');
const editorMetaEl = document.getElementById('editor-meta');
const presetButtonsEl = document.getElementById('preset-buttons');
const scoreNumberEl = document.getElementById('score-number');
const scoreGradeEl = document.getElementById('score-grade');
const gaugeArcEl = document.getElementById('gauge-arc');
const scoreHeadlineEl = document.getElementById('score-headline');
const scoreSubEl = document.getElementById('score-sub');
const statChipsEl = document.getElementById('stat-chips');
const findingsListEl = document.getElementById('findings-list');
const tabCountFindingsEl = document.getElementById('tab-count-findings');
const graphContainerEl = document.getElementById('graph-container');
const aiOutputEl = document.getElementById('ai-output');
const geminiKeyEl = document.getElementById('gemini-key');
const doiResultsEl = document.getElementById('doi-results');

let currentAnalysis = null;
const CIRCUMFERENCE = 2 * Math.PI * 50;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colorForScore(score) {
  if (score >= 85) return '#10b981';
  if (score >= 60) return '#f59e0b';
  return '#f43f5e';
}

function renderGraph(graph) {
  const claims = graph.claims;
  const refs = graph.refs;
  const rows = Math.max(claims.length, refs.length, 1);
  const height = Math.max(240, rows * 52 + 40);
  const width = 560;

  const statusColor = (st) => {
    if (st === 'GROUNDED') return '#10b981';
    if (st === 'UNUSED') return '#94a3b8';
    return '#f43f5e';
  };

  const claimPos = new Map();
  claims.forEach((c, i) => {
    claimPos.set(c.id, { x: 115, y: 42 + i * 50 });
  });
  const refPos = new Map();
  refs.forEach((r, i) => {
    refPos.set(r.id, { x: 445, y: 42 + i * 50 });
  });

  const edgeSvg = graph.edges
    .map((e) => {
      const a = claimPos.get(e.from);
      const b = refPos.get(e.to);
      if (!a || !b) return '';
      const col = e.status === 'GROUNDED' ? '#10b981' : '#f43f5e';
      const dash = e.status === 'GROUNDED' ? '' : 'stroke-dasharray="5,4"';
      return `<path d="M ${a.x + 75} ${a.y} C ${a.x + 155} ${a.y}, ${b.x - 155} ${b.y}, ${b.x - 75} ${b.y}" fill="none" stroke="${col}" stroke-width="2" ${dash} opacity="0.85" />`;
    })
    .join('');

  const claimSvg = claims
    .map((c) => {
      const p = claimPos.get(c.id);
      const col = statusColor(c.status);
      return `
        <g transform="translate(${p.x - 75}, ${p.y - 17})">
          <rect width="150" height="34" rx="8" fill="#182142" stroke="${col}" stroke-width="1.6"/>
          <text x="75" y="15" text-anchor="middle" fill="#eef2ff" font-size="11" font-weight="600">${escapeHtml(c.label)}</text>
          <text x="75" y="28" text-anchor="middle" fill="${col}" font-size="9" font-family="monospace">${escapeHtml(c.status)}</text>
        </g>`;
    })
    .join('');

  const refSvg = refs
    .map((r) => {
      const p = refPos.get(r.id);
      const col = statusColor(r.status);
      return `
        <g transform="translate(${p.x - 75}, ${p.y - 17})">
          <rect width="150" height="34" rx="8" fill="#182142" stroke="${col}" stroke-width="1.6"/>
          <text x="75" y="15" text-anchor="middle" fill="#eef2ff" font-size="11" font-weight="600">${escapeHtml(r.label)}</text>
          <text x="75" y="28" text-anchor="middle" fill="${col}" font-size="9" font-family="monospace">${escapeHtml(r.status)}</text>
        </g>`;
    })
    .join('');

  if (claims.length === 0 && refs.length === 0) {
    graphContainerEl.innerHTML = '<p class="muted">Add inline citations like <code>[1]</code> and a <code>## References</code> section to visualize the claim-evidence graph.</p>';
    return;
  }

  graphContainerEl.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Claim to citation grounding graph">
      <text x="115" y="16" text-anchor="middle" fill="#9aa7cf" font-size="10" font-family="monospace">MANUSCRIPT CLAIMS</text>
      <text x="445" y="16" text-anchor="middle" fill="#9aa7cf" font-size="10" font-family="monospace">BIBLIOGRAPHY</text>
      ${edgeSvg}
      ${claimSvg}
      ${refSvg}
    </svg>`;
}

function render() {
  const text = inputEl.value;
  const res = analyzeManuscript(text);
  currentAnalysis = res;

  editorMetaEl.textContent = `${res.stats.sentences} sentences · ${res.stats.citationsUsed} cited · ${res.stats.referencesListed} refs`;
  scoreNumberEl.textContent = String(res.trustScore);
  scoreGradeEl.textContent = `Grade ${res.grade}`;

  const color = colorForScore(res.trustScore);
  gaugeArcEl.style.stroke = color;
  gaugeArcEl.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - res.trustScore / 100));
  scoreGradeEl.style.color = color;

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
        (f) => `
      <div class="finding-card ${f.severity}">
        <div class="finding-top">
          <span class="finding-title">${escapeHtml(f.id)} &middot; ${escapeHtml(f.title)}</span>
          <span class="sev-pill sev-${f.severity}">${escapeHtml(f.severity)} &middot; ${escapeHtml(f.location)}</span>
        </div>
        <div class="finding-evidence">${escapeHtml(f.evidence)}</div>
        <p class="finding-fix"><strong>Fix:</strong> ${escapeHtml(f.remediation)}</p>
      </div>`
      )
      .join('');
  }

  renderGraph(res.graph);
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
  const apiKey = geminiKeyEl.value.trim();
  const manuscript = inputEl.value.trim();
  if (!manuscript) {
    aiOutputEl.textContent = 'Paste a manuscript first to run AI Peer Review.';
    return;
  }

  const analysis = currentAnalysis || analyzeManuscript(manuscript);

  if (!apiKey) {
    // Instant deterministic semantic rubric fallback (no key required)
    const lines = [
      '=== Instant Peer-Review Rubric (Offline Mode — Add a Gemini API key above for live LLM rewrites) ===',
      `Trust Score: ${analysis.trustScore}/100 (Grade ${analysis.grade})`,
      ''
    ];
    if (analysis.findings.length === 0) {
      lines.push('1. Overall Assessment: Ready for submission. All quantitative statements are either scoped to local experiments or anchored to listed references.');
      lines.push('2. Recommended Next Step: Click "Verify DOIs Live (Crossref)" to confirm external registry resolution.');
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
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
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
    aiOutputEl.textContent = `Gemini API error: ${err.message}\n\nTip: Clear the key box and click "Run AI Peer Review" to use the instant offline rubric.`;
  }
}

async function verifyDoisLive() {
  // Switch to DOI tab
  document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  document.querySelector('[data-tab="doi-check"]').classList.add('active');
  document.getElementById('panel-doi-check').classList.add('active');

  const text = inputEl.value;
  const dois = [...new Set([...text.matchAll(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/g)].map((m) => m[1].replace(/[.,;]$/, '')))];

  if (dois.length === 0) {
    doiResultsEl.innerHTML = '<p class="muted">No DOIs detected in the manuscript. Include DOIs like <code>doi:10.17487/RFC7515</code> to verify against Crossref.</p>';
    return;
  }

  doiResultsEl.innerHTML = `<p class="muted">Querying Crossref API for ${dois.length} DOI(s)...</p>`;
  const cards = [];

  for (const doi of dois) {
    try {
      const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
      if (!r.ok) {
        cards.push(`
          <div class="finding-card CRITICAL">
            <div class="finding-top">
              <span class="finding-title">${escapeHtml(doi)}</span>
              <span class="sev-pill sev-CRITICAL">NOT FOUND (${r.status})</span>
            </div>
            <p class="finding-fix">Crossref could not resolve this DOI. It may be fabricated, mistyped, or unregistered.</p>
          </div>`);
      } else {
        const j = await r.json();
        const title = j?.message?.title?.[0] || 'Untitled work';
        const year = j?.message?.issued?.['date-parts']?.[0]?.[0] || 'n.d.';
        const publisher = j?.message?.publisher || 'Unknown publisher';
        cards.push(`
          <div class="finding-card OK">
            <div class="finding-top">
              <span class="finding-title">${escapeHtml(doi)}</span>
              <span class="sev-pill sev-OK">VERIFIED (${escapeHtml(year)})</span>
            </div>
            <div class="finding-evidence">${escapeHtml(title)}</div>
            <p class="finding-fix">Publisher: ${escapeHtml(publisher)}</p>
          </div>`);
      }
    } catch (err) {
      cards.push(`
        <div class="finding-card HIGH">
          <div class="finding-top">
            <span class="finding-title">${escapeHtml(doi)}</span>
            <span class="sev-pill sev-HIGH">NETWORK ERROR</span>
          </div>
          <p class="finding-fix">${escapeHtml(err.message)}</p>
        </div>`);
    }
  }
  doiResultsEl.innerHTML = cards.join('');
}

// Wire preset buttons
PRESETS.forEach((preset, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `preset-btn${idx === 0 ? ' active' : ''}`;
  btn.innerHTML = `${escapeHtml(preset.name)} <span class="preset-badge">${escapeHtml(preset.badge)}</span>`;
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    inputEl.value = preset.content;
    render();
  });
  presetButtonsEl.appendChild(btn);
});

// Wire tabs
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`panel-${tab.dataset.tab}`).classList.add('active');
  });
});

inputEl.addEventListener('input', render);
document.getElementById('btn-clear').addEventListener('click', () => {
  inputEl.value = '';
  render();
});
document.getElementById('btn-export-bib').addEventListener('click', () => {
  downloadFile('vericite_references.bib', generateVerifiedBibtex(inputEl.value), 'text/plain;charset=utf-8');
});
document.getElementById('btn-export-md').addEventListener('click', () => {
  const md = buildMarkdownAuditReport(currentAnalysis || analyzeManuscript(inputEl.value));
  downloadFile('vericite_audit_report.md', md, 'text/markdown;charset=utf-8');
});
document.getElementById('btn-run-ai').addEventListener('click', runAiReview);
document.getElementById('btn-verify-dois').addEventListener('click', verifyDoisLive);

// Load initial preset
inputEl.value = PRESETS[0].content;
render();
