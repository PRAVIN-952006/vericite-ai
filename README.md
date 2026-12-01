# VeriCite AI — Real-Time Research Claim Grounding & Citation Integrity Studio

Built for **SLAY HACKS 2026**, **VeriCite AI** helps students, researchers, and educators catch hallucinated citations, semantic claim-vs-source misattributions, arithmetic mismatches, ungrounded quantitative claims, and leftover draft placeholders *before* peer review or grading.

## Why We Built It
AI writing assistants have made drafting research papers faster than ever, but they also introduced subtle integrity failures: fabricated DOIs, hallucinated paper titles without DOIs, *real* papers cited for unrelated claims (misattribution), orphaned `[4]` or `\cite{key}` citations, percentage breakdowns that sum to 95%, and unhedged overclaims like *"proves conclusively"*. VeriCite AI pairs a **sub-millisecond deterministic audit engine** with **Grammarly-style inline highlights**, **visual Auto-Fix red/green diffs**, **live Crossref DOI + title + Claim-vs-Abstract verification**, an **Educator Batch / Classroom Audit dashboard**, and **Gemini 2.5 Flash semantic peer review** in a zero-backend, privacy-first browser workbench.

## Key Features
- **Markdown + Native LaTeX Support:** Parses both `[1]` / `[Author2024]` and LaTeX `\cite{...}` / `\bibitem{...}` syntax, with **drag-and-drop `.tex` / `.md` / `.txt` upload**.
- **Grammarly-Style Annotated Highlights:** Toggle between **Edit** and **Annotated Highlights** to inspect color-coded severity underlines directly in the manuscript and jump to findings on click.
- **7 Deterministic Integrity Rules (`VC001`–`VC007`) + 4-Pillar Health Bars:** Evaluates *Claim Grounding*, *Citation Integrity*, *Numerical Consistency* (including ratio-to-percentage mismatches like `16 of 20 (75%)`), and *Rigor* as you type.
- **1-Click Auto-Fix with Visual Red/Green Diff:** Automatically repairs mismatched percentages, hedges absolute superlatives, and removes unused bibliography entries while rendering a line-by-line red/green diff and live Trust Score boost.
- **Live Crossref DOI, Title & Claim-vs-Abstract Alignment:** Queries `api.crossref.org` for DOIs and DOI-less references, then evaluates domain-term alignment (`ALIGNED` / `PARTIAL` / `MISATTRIBUTED`) between each manuscript claim and the cited paper's title/abstract.
- **Batch / Classroom Audit Dashboard (Educators & Program Chairs):** Audit multiple student papers or submissions at once, inspect an integrity leaderboard with pass rate and critical flags, jump into any paper with one click, and export a **Batch CSV** report.
- **Methodology & Responsible AI Disclosure:** Transparent in-app documentation of deterministic gates, lexical alignment boundaries, and zero-backend privacy.
- **Interactive SVG Claim-to-Citation Graph, Gemini 2.5 Flash AI Peer Reviewer (+ Instant Offline Rubric), & 1-Click BibTeX/Markdown Exports.**

## Run Locally & Test (16/16 Passing)
```bash
npm test
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
