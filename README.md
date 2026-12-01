# VeriCite AI — Real-Time Research Claim Grounding & Citation Integrity Studio

Built for **SLAY HACKS 2026**, **VeriCite AI** helps students, researchers, and educators catch hallucinated citations, semantic claim-vs-abstract misattributions, arithmetic mismatches, ungrounded quantitative claims, and leftover draft placeholders *before* peer review or grading.

## Why We Built It
AI writing assistants have made drafting research papers faster than ever, but they also introduced subtle integrity failures: fabricated DOIs, hallucinated titles without DOIs, *real* papers cited for unrelated claims (misattribution), orphaned `\cite[p. 4]{key}` or `(Author et al., 2020)` citations, percentage breakdowns that don't sum to 100%, and unhedged overclaims like *"proves conclusively"*. VeriCite AI pairs a **sub-millisecond deterministic audit engine** with **zero-key in-browser neural embeddings (`Xenova/all-MiniLM-L6-v2`)**, **live Crossref + OpenAlex abstract resolution**, **client-side PDF & BibTeX upload**, **1-click Auto-Fix red/green diffs**, and an **Educator Batch / Classroom Audit dashboard** in a zero-backend, privacy-first browser studio.

## Key Features
- **Universal Academic Parser (Markdown, LaTeX, APA/Harvard, IEEE-Dot, BibTeX & PDF):** Parses `[1]`, `1. ...`, `(Kaplan et al., 2020; Hoffmann et al., 2022)`, `\cite[p. 4]{a,b}`, `\citep[see][p. 12]{b}`, `\bibitem`, standalone `.bib` files, and client-side `.pdf` uploads via `pdf.js`.
- **Zero-Key In-Browser Neural Alignment (`Xenova/all-MiniLM-L6-v2`):** Resolves DOIs and DOI-less titles via Crossref with an automatic **OpenAlex abstract fallback**, then computes 384-dim cosine similarity locally in WebAssembly (zero key required) to flag `ALIGNED`, `PARTIAL`, `MISATTRIBUTED`, or `TITLE-ONLY` citations.
- **Grammarly-Style Exact-Offset Highlights:** Toggle between **Edit** and **Highlights** with exact character-offset highlighting and full keyboard accessibility (`Tab`, `Enter`, `Space`).
- **7 Deterministic Integrity Rules (`VC001`–`VC007`) + 4-Pillar Health Bars:** Checks uncited quantitative claims, orphaned citations, unused references, placeholder DOIs/future years (excluding valid `arXiv:2401.12034` IDs), slash/noun ratio & breakdown math (excluding `95% CI`), overclaims, and draft placeholders (`TBD`, `??`, `[INSERT ...]`).
- **1-Click Auto-Fix with Visual Red/Green Diff:** Repairs mismatched ratios, hedges superlatives, and prunes unused references with a live line-by-line diff.
- **Educator Classroom Batch Audit & Exports:** Upload multiple `.pdf`/`.tex`/`.md`/`.bib` papers at once, inspect class KPIs and a risk-sorted leaderboard, export **Batch CSV**, structured **BibTeX (`.bib`)**, **Markdown (`.md`)**, or **Print / Save PDF**.
- **AI Peer Reviewer (Gemini 2.5 Flash + 1-Click Apply Rewrite):** Passes resolved Crossref/OpenAlex abstracts to Gemini 2.5 Flash for structured JSON rewrites with 1-click **Apply Rewrite**, plus an instant offline rubric.

## Run Locally & Test (40/40 Passing)
```bash
npm test
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
