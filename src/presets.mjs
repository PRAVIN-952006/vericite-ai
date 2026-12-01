export const PRESETS = [
  {
    id: 'llm-draft-flaws',
    name: 'AI-Drafted Paper (Multiple Flaws)',
    badge: 'NEEDS FIX',
    description: 'Realistic LLM-assisted research draft containing an orphaned citation, placeholder DOI, arithmetic mismatch, uncited benchmark claim, and TBD marker.',
    content: `# Autonomous Diagnostic Triage with Multimodal Transformers

Large language models have recently transformed clinical decision support, reducing diagnostic latency by 47.3% across hospital emergency departments. Previous benchmark evaluations demonstrated strong generalization on structured imaging cohorts [1], while federated adaptation further improved cross-site recall [4].

In our cohort breakdown, patient records were distributed across 42% cardiology, 35% oncology, and 18% neurology cases. Out of the audited hospital sites, 16 of 20 (75%) met the latency SLA threshold. Furthermore, our architecture proves conclusively that lightweight distillation completely eliminates hallucination in clinical summarization.

Final ablation results on the rural clinic split will be added in Table 3 (TBD).

## References
[1] Vaswani, A. et al. Attention Is All You Need. NeurIPS 2017. doi:10.48550/arXiv.1706.03762
[2] Smith, J. Synthetic Clinical Benchmarks. Journal of AI Medicine, 2029. doi:10.0000/placeholder.999
[3] Devlin, J. et al. BERT: Pre-training of Deep Bidirectional Transformers. NAACL 2019.`
  },
  {
    id: 'latex-manuscript',
    name: 'LaTeX Preprint (\\cite & \\bibitem)',
    badge: 'LATEX',
    description: 'LaTeX manuscript with \\cite{...} and \\bibitem{...} entries, demonstrating native LaTeX parsing plus a broken \\cite{unknown2025} key and ratio error.',
    content: `\\section{Introduction}
Neural code generation models achieved 14 of 20 (60%) pass@1 accuracy across benchmark tasks \\cite{chen2021codex}. However, static verification remains essential to catch subtle memory-safety regressions \\cite{unknown2025}.

\\begin{thebibliography}{9}
\\bibitem{chen2021codex} Chen, M. et al. Evaluating Large Language Models Trained on Code. arXiv:2107.03374, 2021.
\\bibitem{unused2020} Brown, T. et al. Language Models are Few-Shot Learners. NeurIPS 2020.
\\end{thebibliography}`
  },
  {
    id: 'student-essay-drift',
    name: 'Student Literature Review (Citation Gaps)',
    badge: 'REVIEW',
    description: 'Undergraduate seminar review with uncited statistics, an unused bibliography source, and an unverified reference lacking a publication year.',
    content: `# Renewable Microgrids in Coastal Communities

Recent field deployments show that hybrid solar-battery microgrids cut diesel generator fuel consumption by 63% during monsoon outages. Policy analyses highlight tariff design as the decisive factor in rural adoption [1].

Community-owned cooperatives achieved 94.2% uptime across 12 island pilots [2]. However, battery recycling standards remain uneven across developing regions, and our review is the first ever to compare South Asian and Pacific island regulations.

## References
[1] International Energy Agency. Renewables Grid Integration Report, 2024.
[2] Patel, R. Coastal Microgrid Resilience Study. IEEE SmartGrid.
[3] Chen, L. Offshore Wind Turbine Blade Acoustics, 2022.`
  },
  {
    id: 'clean-verified-paper',
    name: 'Verified Camera-Ready Abstract (Grade A)',
    badge: 'GRADE A',
    description: 'Clean, fully grounded manuscript where every quantitative claim is cited or scoped to own experiments, arithmetic reconciles, and all references verify.',
    content: `# Deterministic Wire-Format Auditing for Cryptographic Libraries

Parser differentials in ASN.1 DER and JSON Web Signatures have caused recurring signature-validation bypasses across production runtimes [1]. In our controlled evaluation across 14 test vectors, we observed 9 non-canonical acceptance behaviors in legacy Python parsers while modern Rust-backed decoders rejected 14 of 14 (100.0%) malformed inputs.

Our benchmark workload was distributed across 50% DER certificates, 30% JWS compact tokens, and 20% CBOR payloads, achieving median latency of 15 ns per DER frame in our measurements [2].

## References
[1] Jones, M., Bradley, J., and Sakimura, N. JSON Web Signature (JWS), RFC 7515, 2015. doi:10.17487/RFC7515
[2] Bormann, C. and Hoffman, P. Concise Binary Object Representation (CBOR), RFC 8949, 2020. doi:10.17487/RFC8949`
  }
];
