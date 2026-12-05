# trustline — preregistered acceptance checks (v1)

Written and committed before any payment attempt is sent to the testnet contract. The SHA-256
of this file is recorded in `docs/EVIDENCE.md`. Any change after the first run is a new
version (PREREGISTRATION-v2.md) with a new hash; this file is not edited.

## Setup (already done, not a check)

- Network: Concordium testnet. Module `0c992a365ab4df5d2d6003ff90285452900e559dbb461f18e9642f150d4851c1`.
- Contract instance `<13262,0>`, created by `owner` with 20 CCD.
- Policy at start: agent = `agent` account, per-payment cap 5 CCD, daily cap 8 CCD,
  expiry 2027-01-31 00:00 UTC, allowlist = [`vendor`].
- Four accounts from one test identity (Test IDP, fictional attributes): owner, agent,
  vendor, stranger.

## Procedure

`trustline demo` runs the rows below in order, inside one UTC day. For each row, before
signing, the agent computes its own prediction from the local copy of the rules
(`cli/src/policy.js`) and writes it down. It then submits the transaction anyway, so every
refusal is a real rejected transaction on chain, not a client-side skip. The chain's outcome
and reject code are read back from the finalized transaction.

| Row | Sender | Call | Expected |
| --- | --- | --- | --- |
| A1 | agent | pay vendor 2 CCD | success, `Paid` event, spent today 2 |
| A2 | agent | pay vendor 3 CCD | success, spent today 5 |
| R1 | agent | pay stranger 1 CCD | reject `RecipientNotAllowed` (-5) |
| R2 | agent | pay vendor 6 CCD | reject `OverPaymentCap` (-6) |
| R3 | agent | pay vendor 4 CCD | reject `OverDailyCap` (-7), since 5 + 4 > 8 |
| R4 | stranger | pay vendor 1 CCD | reject `NotAgent` (-2) |
| R5 | agent | setPolicy with caps raised to 1000 CCD | reject `NotOwner` (-10) |
| P1 | owner | setPaused true | success |
| R6 | agent | pay vendor 1 CCD | reject `Paused` (-3) |
| P2 | owner | setPaused false | success |
| A3 | agent | pay vendor 1 CCD | success, spent today 6 |
| P3 | owner | setPolicy with expiry 1 minute in the past | success |
| R7 | agent | pay vendor 1 CCD | reject `Expired` (-4) |
| P4 | owner | setPolicy back to the start policy | success |

## Pass lines

1. Every A row succeeds and every R row is rejected with exactly the expected code.
2. The agent's local prediction matches the chain outcome on every A and R row (10 of 10).
3. The contract balance after the run is 20 − 6 = 14 CCD, and the vendor received exactly
   6 CCD from the contract. The stranger received nothing from the contract.
4. Each A row emits one `Paid` event with the agent's purpose text.

Fail on any of these is reported as a failure in `docs/EVIDENCE.md`, not re-run until it passes.

## Agent Registry checks

- B1: the agent is registered in the testnet CIS-8004 Agent Registry `<12802,0>`, its Agent
  Card is hosted on GitHub Pages, and the registry's `check-badge` endpoint returns
  `badge_valid: true` for it.
- B2: the hosted Agent Card names the policy contract `<13262,0>`, so a counterparty can find
  the limits from the badge alone.

## Out of scope for v1 (shadow/untested)

- x402 payments from the policy contract.
- Zero-knowledge attribute proofs about the owner.
- Policy changes across a UTC day boundary on chain (covered only by the local simulator test).
- Any mainnet behaviour.
