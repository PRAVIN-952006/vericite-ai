# VeriCite AI — Real-Time Research Claim Grounding & Citation Integrity Studio

Built for **SLAY HACKS 2026**, **VeriCite AI** helps students, researchers, and educators catch hallucinated citations, arithmetic mismatches, ungrounded quantitative claims, and leftover draft placeholders *before* peer review or grading.

## Why We Built It
AI writing assistants have made drafting research papers faster than ever, but they also introduced subtle integrity failures: fabricated DOIs, hallucinated paper titles without DOIs, orphaned `[4]` or `\cite{key}` citations, percentage breakdowns that sum to 95%, and unhedged overclaims like *"proves conclusively"*. VeriCite AI pairs a **sub-millisecond deterministic audit engine** with **live Crossref DOI + bibliographic title verification**, **1-click Auto-Fix**, and **Gemini 2.5 Flash semantic peer review** in a zero-backend, privacy-first browser workbench.

## Key Features
- **Markdown + Native LaTeX Support:** Parses both `[1]` / `[Author2024]` and LaTeX `\cite{...}` / `\bibitem{...}` syntax, with **drag-and-drop `.tex` / `.md` / `.txt` upload**.
- **7 Deterministic Integrity Rules (`VC001`–`VC007`) + 4-Pillar Health Bars:** Evaluates *Claim Grounding*, *Citation Integrity*, *Numerical Consistency* (including ratio-to-percentage mismatches like `16 of 20 (75%)`), and *Rigor* as you type, with click-to-jump highlighting.
- **1-Click Auto-Fix:** Automatically repairs mismatched percentages, hedges absolute superlatives, and removes unused bibliography entries while showing a live repair summary and Trust Score boost.
- **Live Crossref DOI & Title Hallucination Verifier:** Queries `api.crossref.org` for both explicit DOIs and DOI-less references via bibliographic title search + token-overlap similarity scoring.
- **Interactive SVG Claim-to-Citation Graph:** Maps manuscript claims to bibliography entries in green/red.
- **Gemini 2.5 Flash AI Peer Reviewer (+ Instant Offline Rubric) & 1-Click BibTeX/Markdown Exports.**

## Run Locally & Test
```bash
npm test
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
