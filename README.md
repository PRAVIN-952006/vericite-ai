# VeriCite AI

**Real-Time Academic Citation, Claim Grounding & Integrity Studio**

Built for **SLAY HACKS 2026**. VeriCite AI runs 100% client-side in the browser with no backend server, combining a sub-millisecond deterministic audit engine (`VC001`–`VC007`) with live Crossref + OpenAlex verification, in-browser neural embeddings (`Xenova/all-MiniLM-L6-v2` via Transformers.js WASM), 1-Click Auto-Fix diffs, and an Educator Classroom Batch Audit dashboard.

![VeriCite AI Studio Audit with inline highlights](docs/screenshots/01_studio_highlights.png)

## Why VeriCite AI?

AI writing assistants have accelerated academic drafting, but they also introduced subtle integrity failures:
- **Fabricated DOIs** (`10.0000/placeholder.999`) and hallucinated paper titles
- **Semantic misattribution** — citing a real paper (such as *Attention Is All You Need*) to support an unrelated clinical claim
- **Orphaned citations** (`[4]`, `\cite[p. 4]{unknown}`) and unused bibliography entries
- **Arithmetic & breakdown mismatches** (`42% + 35% + 18% = 95%`, or `16 of 20 (75%)` when `16/20 = 80.0%`)
- **Unhedged overclaims** (*"proves conclusively"*) and leftover draft placeholders (`TBD`, `??`)

## Architecture

```mermaid
flowchart LR
    A[Manuscript Input: .pdf .tex .md .bib] --> B[Universal Academic Parser]
    B --> C[Deterministic Engine <1 ms: VC001-VC007]
    C --> D[Inline Highlights & 1-Click Auto-Fix Diff]
    C --> E[Interactive SVG Claim-to-Citation Graph]
    B --> F[Crossref REST + OpenAlex Fallback]
    F --> G[In-Browser all-MiniLM-L6-v2 WASM]
    G --> H[Claim-vs-Abstract Alignment]
    C --> I[Educator Batch Audit & CSV]
    H --> J[Gemini 2.5 Flash / Offline Rubric]
```

## Feature Showcase

### 1. Live Crossref + OpenAlex & In-Browser Neural Misattribution Detection
Resolves DOIs and DOI-less references live against Crossref (with automatic OpenAlex fallback for DataCite/arXiv DOIs), then computes 384-dimensional cosine similarity locally in WebAssembly (`Xenova/all-MiniLM-L6-v2`) to catch real papers cited for unrelated claims.

![Live Crossref, OpenAlex and MiniLM-L6-v2 verification](docs/screenshots/02_crossref_neural_ai.png)

### 2. 1-Click Auto-Fix with Visual Red/Green Line Diff
Repairs mismatched ratios (`16 of 20 (75%)` -> `80.0%`), hedges absolute superlatives, and prunes unused references while rendering an auditable line-by-line diff and live Trust Score boost.

![1-Click Auto-Fix visual red/green diff](docs/screenshots/03_autofix_diff.png)

### 3. Educator Batch / Classroom Audit Dashboard
Instructors, TA graders, and conference chairs can drop multiple `.pdf`, `.tex`, `.md`, or `.bib` submissions, inspect class KPIs and a risk-sorted leaderboard, jump into any flagged paper, and export a **Batch CSV**.

![Educator Classroom Batch Audit dashboard](docs/screenshots/04_classroom_batch.png)

### 4. Interactive SVG Claim-to-Citation Graph
Maps every quantitative claim directly to its cited references in green (grounded) or red (orphaned/ungrounded) with hover inspection.

![Interactive SVG Claim-to-Citation Graph](docs/screenshots/05_citation_graph.png)

## Deterministic Integrity Rules (`VC001`–`VC007`)

| Rule | Category | What It Detects |
| :--- | :--- | :--- |
| **`VC001`** | Grounding | Uncited quantitative claims (percentages, sample sizes, latency/accuracy figures) |
| **`VC002`** | Citations | Orphaned inline citations (`[4]`, `\cite[p. 4]{missing}`, `(Author, 2021)`) missing from References |
| **`VC003`** | Citations | Unused bibliography entries never referenced in the manuscript body |
| **`VC004`** | Integrity | Placeholder DOIs (`10.0000/...`) and impossible future publication years (excluding valid `arXiv` IDs) |
| **`VC005`** | Arithmetic | Percentage breakdowns not summing to `100%` and ratio-to-percentage mismatches (excluding `95% CI` intervals) |
| **`VC006`** | Rigor | Unhedged absolute superlatives and overclaims (*"proves conclusively"*, *"completely eliminates"*) |
| **`VC007`** | Completeness | Leftover draft markers (`TBD`, `TODO`, `??`, `[INSERT ...]`) |

## Responsible AI & Privacy

- **Transparent & Repeatable:** Every Trust Score deduction (`VC001`–`VC007`) is 100% deterministic.
- **Honest Semantic Boundaries:** Local `all-MiniLM-L6-v2` cosine similarity flags probable misattribution (`MISATTRIBUTED` / `PARTIAL`) for human review rather than claiming formal logical entailment.
- **No Server Storage:** Unpublished manuscripts stay strictly on the user's device; Crossref and OpenAlex receive only DOI or bibliographic reference strings.

## Run Locally & Test (`40/40` Passing)

```bash
npm test
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser.

## License

Released under the [MIT License](LICENSE).
