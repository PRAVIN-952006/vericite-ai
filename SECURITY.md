# Security Policy

## Architecture & Privacy Model

VeriCite AI runs 100% client-side in the browser with no backend server and no server-side manuscript storage.

- Deterministic checks (`VC001`–`VC007`), PDF text extraction (`pdf.js`), and local semantic embeddings (`Xenova/all-MiniLM-L6-v2` via Transformers.js WASM) execute locally in the browser.
- Live scholarly lookups send only DOI strings or bibliographic reference titles to the public Crossref and OpenAlex REST APIs.
- Optional AI Peer Reviewer sessions remain strictly in browser memory and are never persisted to disk or sent to third-party servers other than the selected provider endpoint.

## Reporting a Vulnerability

If you discover a security issue (such as an XSS vector in manuscript rendering, unsafe URL handling, or a supply-chain issue in dependencies), please report it privately via GitHub Security Advisories on this repository rather than opening a public issue.

Please include:
- A clear description of the issue and affected file/line
- Minimal reproduction steps or sample input
- Expected vs. observed behavior
