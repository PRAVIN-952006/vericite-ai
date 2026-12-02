# Contributing to VeriCite AI

Contributions, bug reports, and adversarial test cases are welcome.

## Development Workflow

1. Fork the repository and create a topic branch from `main`.
2. Make focused, well-scoped changes in `src/`, `index.html`, or `styles.css`.
3. Add or update unit tests in `tests/engine.test.mjs` covering your change.
4. Run the full syntax check and test suite before opening a pull request:

```bash
node --check src/engine.mjs src/semantic.mjs src/pdf.mjs src/presets.mjs src/app.mjs
npm test
```

## Pull Request Expectations

- All automated tests (`npm test`) and GitHub Actions CI checks must pass.
- Deterministic rules (`VC001`–`VC007`) must remain repeatable, fast, and free of false positives on valid LaTeX, APA, IEEE, and BibTeX inputs.
- Keep the application strictly client-side with no required backend services.
