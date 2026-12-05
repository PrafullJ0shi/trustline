# Changelog

## 0.1.0 — 2026-12-05

- Design document written first.
- `trustline_policy` contract: per-payment cap, daily cap (UTC day), allowlist, expiry,
  pause, owner withdraw, `Paid` event log; 11 integration tests.
- Testnet: module deployed, instance `<13262,0>` created with 20 CCD.
- Preregistered acceptance checks (SHA-256 `d5b2e5d9…fc48`) and run v1: 3 payments made,
  7 calls refused on chain, 10 of 10 outcomes as the agent predicted.
- Agent registered in the testnet Agent Registry (token 1774, badge `JyP9YNvJ2ZBoVtrc28XGZ`);
  Agent Card names the policy contract; badge check valid.
- CLI: `status`, `pay`, `pause`, `resume`, `demo`, `check`. Testnet only.
- Live page on GitHub Pages with the run and a live counterparty check.
