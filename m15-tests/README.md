# M15 floating acoustic habitats
M15 is a presentation-only extension of M14. Numeric observation, acoustic distance, source identity, and original audio are unchanged. The existing terrain receipt carries an optional versioned sky companion; older receipts are still readable. Observations in the sky zone may earn independent eligibility for six forms; one primary form is selected, with rendering-only overlap/budget/clearance suppression. No filler is invented.

`node --test m13-tests/*.test.mjs m15-tests/sky.test.mjs` runs the 24 regression groups.  
`node m15-tests/full-audit.mjs` creates synthetic 16×30s PCM in memory and checks actual analysis, 1/5/30s, receipt reconstruction parity, and mesh invariants in all three modes. It writes local JSON reports.  
`node m15-tests/sample-audit.mjs` generates a 96s synthetic WAV and checks the shapes. The fixture is intended for analysis, not listening.

All thresholds are artistic, versioned transfer functions. They do not identify a sound source or its physical direction. CPU browser import/reload and geometry-level ray tests passed; live hardware GPU, real microphone pressure and iPhone Safari still require device verification.
