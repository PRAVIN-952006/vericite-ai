# SLAY HACKS 2026 — Devpost Submission Copy & 3-Minute Demo Script

## Project Name
**VeriCite AI**

## Tagline
Real-time LaTeX/Markdown claim grounding, 1-click Auto-Fix, live Crossref DOI + title verification, and Gemini-powered peer review for researchers and educators.

## Inspiration
AI writing assistants have made drafting papers faster than ever—but they also introduced a silent integrity crisis: fabricated DOIs (`10.0000/placeholder`), hallucinated paper titles, orphaned `\cite{unknown}` or `[4]` citations, percentage breakdowns that sum to 95%, and unhedged overclaims like *"proves conclusively"*. Educators and reviewers waste hours catching these errors manually. We built **VeriCite AI** to give every student and researcher a real-time, privacy-first integrity workbench before they ever submit.

## What It Does
- **Sub-Millisecond Deterministic Engine (`VC001`–`VC007`) + Native LaTeX Support:** Parses Markdown and LaTeX (`\cite{...}`, `\bibitem{...}`), supports **drag-and-drop `.tex`/`.md` upload**, and scores manuscripts across 4 live health pillars (*Grounding, Citations, Arithmetic, Rigor*) with click-to-jump findings.
- **1-Click Auto-Fix:** Automatically repairs mismatched ratios (`16 of 20 (75%)` → `80.0%`), hedges absolute superlatives, and prunes unused bibliography entries while boosting the Trust Score live.
- **Interactive SVG Claim-to-Citation Graph:** Maps every quantitative claim to its bibliography entry, highlighting grounded links in green and uncited/orphaned/suspicious nodes in red.
- **Live Crossref DOI + Bibliographic Title Verification:** Queries `api.crossref.org` for both explicit DOIs and DOI-less references using token-overlap similarity to catch hallucinated titles *even when no DOI is provided*.
- **AI Peer Reviewer (Gemini 2.5 Flash + Instant Offline Rubric):** Integrates with **Gemini 2.5 Flash** (BYOK, kept strictly in browser memory) for deep semantic critique and hedged rewrites, plus an instant offline rubric mode so judges can test with zero setup.
- **One-Click Exports:** Downloads structured **BibTeX (`.bib`)** and **Markdown Audit Reports (`.md`)**.

## How We Built It
- Pure ES2022 modular JavaScript (`src/engine.mjs`, `src/app.mjs`, `src/presets.mjs`) with **zero runtime dependencies**, backed by a 6-test automated suite (`node --test`).
- Custom SVG trust-score gauge, 4-pillar health bars, and bipartite claim-to-reference graph renderer.
- Direct browser integration with **Crossref REST API** (`works/<doi>` and `query.bibliographic`) and **Google Gemini 2.5 Flash API**—zero backend required, keeping unpublished manuscripts private in the browser.

## Built With
JavaScript, HTML5, CSS3, SVG, Node.js, Gemini 2.5 Flash API, Crossref REST API, GitHub Pages

---

## 3-Minute Demo Video Script (Screen Recording)
1. **0:00–0:35 (The Problem & Live Audit):** Open the live app on the **"AI-Drafted Paper (Multiple Flaws)"** preset. Show the `0/100 · Grade F` gauge, 4-pillar breakdown bars, and click a finding to jump straight to the flawed line in the editor.
2. **0:35–1:15 (Claim-Citation Graph & Live Crossref Verifier):** Open **Claim-Citation Graph** to show red/green claim-to-reference edges. Click **Verify Citations Live (Crossref)**—show `[1]` verifying live, `[2]` failing `NOT FOUND (404)` on the fake DOI, and `[3]` verifying by title overlap even without a DOI.
3. **1:15–1:55 (1-Click Auto-Fix + LaTeX Upload):** Click **1-Click Auto-Fix** and watch the repair banner list the exact fixes while the Trust Score jumps live. Then click **LaTeX Preprint (`\cite` & `\bibitem`)** (or drag-and-drop a `.tex` file) to demonstrate native LaTeX auditing.
4. **1:55–2:35 (AI Peer Reviewer & Grade A Exports):** Click **AI Peer Reviewer → Run AI Peer Review** (Gemini 2.5 Flash or offline rubric), switch to **"Verified Camera-Ready Abstract (Grade A)"**, and export `.bib` and `.md` reports.
5. **2:35–3:00 (Closing):** Highlight zero runtime dependencies, `node --test` suite, and privacy-first browser architecture.
