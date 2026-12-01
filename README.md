# VeriCite AI — Real-Time Research Claim Grounding & Citation Integrity Studio

Built for **SLAY HACKS 2026**, **VeriCite AI** helps researchers, students, and educators catch hallucinated citations, arithmetic mismatches, ungrounded quantitative claims, and leftover draft placeholders *before* peer review or grading.

## Why We Built It
AI-assisted writing has accelerated drafting, but it also introduced a wave of subtle integrity failures: fabricated DOIs, orphaned `[4]` citations, percentage breakdowns that sum to 95%, and unhedged claims like *"proves conclusively"*. VeriCite AI pairs a **sub-millisecond deterministic audit engine** with **live Crossref DOI verification** and **Gemini 2.5 Flash semantic peer review** in a zero-backend, privacy-first browser workbench.

## Key Features
- **7 Deterministic Integrity Rules (`VC001`–`VC007`):**
  - `VC001` Uncited Quantitative Claim
  - `VC002` Orphaned Inline Citation
  - `VC003` Unused Reference Entry
  - `VC004` Suspicious / Placeholder Citation Metadata (fake DOIs, future years, missing years)
  - `VC005` Arithmetic & Percentage Sum Mismatch (e.g., `16 of 20 (75%)` or breakdowns summing != 100%)
  - `VC006` Unsupported Superlative / Overclaim
  - `VC007` Unresolved Draft Placeholder (`TBD`, `TODO`, `??`, `XX%`)
- **Interactive SVG Claim-to-Reference Graph:** Instantly visualizes grounded vs. uncited claims and orphaned/suspicious bibliography entries.
- **Live Crossref DOI Verification:** Queries `https://api.crossref.org/works/<doi>` right from the browser to confirm whether each DOI resolves to a real publication.
- **Gemini 2.5 Flash AI Peer Reviewer (+ Instant Offline Rubric):** Enter a Gemini API key (kept strictly in browser memory) for deep semantic critique and hedged rewrites, or run the built-in deterministic peer-review rubric with zero setup.
- **One-Click Exports:** Download structured **BibTeX (`.bib`)** and **Markdown Audit Reports (`.md`)**.

## Run Locally & Test
```bash
npm test
python3 -m http.server 8080
```
Open `http://localhost:8080` in your browser.
