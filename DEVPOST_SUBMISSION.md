# SLAY HACKS 2026 — Devpost Submission Copy & 3-Minute Demo Script

## Project Name
**VeriCite AI**

## Tagline
Real-time claim grounding, citation integrity, live Crossref DOI verification, and Gemini-powered peer review for students, researchers, and educators.

## Inspiration
AI writing assistants have made drafting research papers and literature reviews faster than ever—but they also introduced a silent integrity crisis: fabricated DOIs (`10.0000/placeholder`), orphaned `[4]` citations, percentage breakdowns that sum to 95% instead of 100%, and unhedged overclaims like *"proves conclusively"*. Educators and peer reviewers waste hours manually catching these errors. We built **VeriCite AI** to give every student and researcher a real-time, privacy-first integrity workbench before they ever hit submit.

## What It Does
- **Sub-Millisecond Deterministic Audit Engine (`VC001`–`VC007`):** Flags uncited quantitative claims, orphaned inline citations, unused bibliography entries, suspicious/placeholder DOIs or future years, ratio/percentage arithmetic mismatches (e.g., `16 of 20 (75%)`), unhedged superlatives, and leftover `TBD`/`??` placeholders as you type.
- **Interactive SVG Claim-to-Citation Graph:** Maps every quantitative claim in your manuscript directly to its bibliography entry, highlighting grounded links in green and uncited/orphaned/suspicious nodes in red.
- **Live Crossref DOI Verification:** Queries `api.crossref.org` directly from the browser to confirm whether every DOI in your references resolves to a real published paper, displaying the verified title, publication year, and publisher.
- **AI Peer Reviewer (Gemini 2.5 Flash + Instant Offline Rubric):** Integrates with **Gemini 2.5 Flash** (BYOK, kept strictly in browser memory) to generate deep semantic peer-review critiques and hedged academic rewrites—plus an instant offline deterministic rubric mode so judges can test with zero setup.
- **One-Click Exports:** Downloads clean **BibTeX (`.bib`)** and **Markdown Audit Reports (`.md`)**.

## How We Built It
- Pure ES2022 modular JavaScript (`src/engine.mjs`, `src/app.mjs`, `src/presets.mjs`) with **zero runtime dependencies**, tested via Node's native test runner (`node --test`).
- Custom SVG trust-score gauge and bipartite claim-to-reference graph renderer.
- Direct browser integration with the **Crossref REST API** and **Google Gemini 2.5 Flash REST API**—no backend server required, so unpublished manuscripts never leave the user's browser unless they explicitly invoke Gemini or Crossref.

## Built With
JavaScript, HTML5, CSS3, SVG, Node.js, Gemini 2.5 Flash API, Crossref REST API, GitHub Pages

---

## 3-Minute Demo Video Script (Screen Recording)
1. **0:00–0:30 (The Problem):** Open the live site with the **"AI-Drafted Paper (Multiple Flaws)"** preset loaded. Point out the Trust Score (`0/100 · Grade F`) and show how an AI-assisted draft looks polished at a glance—yet VeriCite instantly catches 7 distinct flaws including an orphaned `[4]` citation, a fake 2029 DOI, `16 of 20 (75%)` math error, and a 95% breakdown sum.
2. **0:30–1:15 (Claim-Citation Graph & Live DOI Check):** Click the **Claim-Citation Graph** tab to show the visual red/green mapping between manuscript claims and references. Then click **Verify DOIs Live (Crossref)**—watch `10.48550/arXiv.1706.03762` verify live while the fake `10.0000/placeholder.999` fails with `NOT FOUND (404)`.
3. **1:15–2:00 (Live Editing & AI Peer Reviewer):** Fix the math (`75% -> 80%`) and remove `(TBD)` live in the editor so judges see the Trust Score jump in real time. Click **AI Peer Reviewer → Run AI Peer Review** (using either your Gemini key or offline rubric mode) to show actionable revision feedback.
4. **2:00–2:40 (Camera-Ready Grade A + Exports):** Switch to the **"Verified Camera-Ready Abstract (Grade A)"** preset (`100/100`, all-green graph, Crossref-verified RFC DOIs), then click **Export BibTeX** and **Export Report (.md)**.
5. **2:40–3:00 (Closing):** Mention the automated `node --test` unit test suite and zero-backend privacy architecture.
