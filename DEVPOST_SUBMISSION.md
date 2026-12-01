# SLAY HACKS 2026 — Devpost Submission Copy & 3-Minute Demo Script

## Project Name
**VeriCite AI**

## Tagline
Real-time LaTeX/Markdown claim grounding, Grammarly-style inline highlights, visual Auto-Fix diffs, live Crossref Claim-vs-Abstract verification, and Gemini peer review.

## Inspiration
AI writing assistants have made drafting papers faster than ever—but they also introduced a silent integrity crisis: fabricated DOIs (`10.0000/placeholder`), hallucinated paper titles, *real* papers cited for completely unrelated claims (misattribution), orphaned `\cite{unknown}` or `[4]` citations, percentage breakdowns that sum to 95%, and unhedged overclaims like *"proves conclusively"*. Educators and reviewers waste hours catching these errors manually. We built **VeriCite AI** to give every student and researcher a real-time, privacy-first integrity workbench before they ever submit.

## What It Does
- **Sub-Millisecond Deterministic Engine (`VC001`–`VC007`) + Native LaTeX Support:** Parses Markdown and LaTeX (`\cite{...}`, `\bibitem{...}`), supports **drag-and-drop `.tex`/`.md` upload**, and scores manuscripts across 4 live health pillars (*Grounding, Citations, Arithmetic, Rigor*).
- **Grammarly-Style Annotated Highlights Mode:** Toggle between **Edit** and **Annotated Highlights** to inspect color-coded severity underlines directly inside the manuscript and click any highlight to jump to its audit card.
- **1-Click Auto-Fix with Visual Red/Green Line Diff:** Automatically repairs mismatched ratios (`16 of 20 (75%)` → `80.0%`), hedges absolute superlatives, and prunes unused bibliography entries while displaying a line-by-line red/green diff and Trust Score boost.
- **Live Crossref DOI, Title & Claim-vs-Abstract Misattribution Detector:** Queries `api.crossref.org` for both explicit DOIs and DOI-less references using token-overlap similarity, then checks **Claim-vs-Source Semantic Alignment** (`ALIGNED` / `PARTIAL` / `MISATTRIBUTED`) against the resolved paper's title and abstract—catching real papers cited for unrelated claims (e.g., citing *Attention Is All You Need* for clinical imaging triage).
- **Interactive SVG Claim-to-Citation Graph:** Maps every quantitative claim to its bibliography entry, highlighting grounded links in green and uncited/orphaned/suspicious nodes in red.
- **AI Peer Reviewer (Gemini 2.5 Flash + Instant Offline Rubric):** Integrates with **Gemini 2.5 Flash** (BYOK, kept strictly in browser memory) for deep semantic critique and hedged rewrites, plus an instant offline rubric mode so judges can test with zero setup.
- **One-Click Exports:** Downloads structured **BibTeX (`.bib`)** and **Markdown Audit Reports (`.md`)**.

## How We Built It
- Pure ES2022 modular JavaScript (`src/engine.mjs`, `src/app.mjs`, `src/presets.mjs`) with **zero runtime dependencies**, backed by a 7-test automated suite (`node --test`).
- Custom SVG trust-score gauge, 4-pillar health bars, inline manuscript annotator, line-diff renderer, and bipartite claim-to-reference graph renderer.
- Direct browser integration with **Crossref REST API** (`works/<doi>` and `query.bibliographic`) and **Google Gemini 2.5 Flash API**—zero backend required, keeping unpublished manuscripts private in the browser.

## Built With
JavaScript, HTML5, CSS3, SVG, Node.js, Gemini 2.5 Flash API, Crossref REST API, GitHub Pages

---

## 3-Minute Demo Video Script (Screen Recording)
1. **0:00–0:35 (The Problem & Annotated Highlights):** Open the live app on the **"AI-Drafted Paper (Multiple Flaws)"** preset. Show the `0/100 · Grade F` gauge and 4-pillar breakdown bars, then click **Annotated Highlights** in the editor header to reveal Grammarly-style color-coded underlines directly in the manuscript.
2. **0:35–1:25 (Claim-Citation Graph & Live Crossref Claim-vs-Abstract Alignment):** Open **Claim-Citation Graph** to show red/green claim-to-reference edges. Click **Verify Citations Live (Crossref)**—show `[1]` resolving live, `[2]` failing `NOT FOUND (404)` on the fake DOI, `[3]` verifying by title overlap, and the **Claim-vs-Source Semantic Alignment** section flagging `[1]` as `MISATTRIBUTED` because *Attention Is All You Need* does not support a clinical imaging triage claim.
3. **1:25–2:05 (1-Click Auto-Fix Visual Diff + LaTeX Upload):** Click **1-Click Auto-Fix** and show the **red/green line diff** repairing `16 of 20 (75%)` → `80.0%`, hedging `"proves conclusively"`, and removing unused `[5]` while the Trust Score jumps live. Then load **LaTeX Preprint (`\cite` & `\bibitem`)** (or drag-and-drop a `.tex` file).
4. **2:05–2:40 (AI Peer Reviewer & Grade A Exports):** Click **AI Peer Reviewer → Run AI Peer Review** (Gemini 2.5 Flash or offline rubric), switch to **"Verified Camera-Ready Abstract (Grade A)"**, and export `.bib` and `.md` reports.
5. **2:40–3:00 (Closing):** Highlight zero runtime dependencies, 7/7 `node --test` suite, and privacy-first browser architecture.
