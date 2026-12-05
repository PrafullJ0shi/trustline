# trustline — design

Written before any code. If the code and this file disagree, this file is updated first.

## What it is

trustline lets the owner of an AI agent set spending limits that the chain enforces, and
lets anyone who deals with the agent read those limits before they do.

The owner deploys a small policy contract on Concordium and funds it. The agent never holds
the money. It can only ask the contract to pay, and the contract pays only when every rule in
the owner's policy holds:

- the caller is the agent account the owner named,
- the policy has not expired and is not paused,
- the recipient is on the owner's allowlist,
- the amount is at or below the per-payment cap,
- the amount plus what was already paid today is at or below the daily cap.

Anything else is rejected by the contract, on chain, with a reason code. Accepted payments
emit an event with the agent's stated purpose, so the contract's event log is the agent's
audit trail.

The agent is registered in Concordium's Agent Registry (CIS-8004) and carries the Verified by
Concordium badge. Its Agent Card names the policy contract, so a counterparty can check, in
one call, that an identity-backed account owns the agent and what the agent is allowed to
spend.

Hackathon: Concordium Trusted Agents Hackathon (Encode Club). Testnet only.

## Pieces

| Piece | Where | What it does |
| --- | --- | --- |
| Policy contract | `contract/` (Rust, concordium-std) | Holds CCD, enforces the policy, logs payments |
| Agent CLI | `cli/` (Node, @concordium/web-sdk) | Proposes payments, submits them only through the contract |
| Registry | Agent Registry MCP service | Builds the CIS-8004 register and setAgentURI parameters we sign |
| Owner CLI | same package | Deploys, funds, sets and changes the policy |
| Check | same package | Reads badge, owner credential and policy for any agent |
| Live page | `docs/` (static, GitHub Pages) | Policy, every attempt, allowed or refused, with CCDScan links |

## Contract rules in one paragraph

State: owner, agent, allowlist, per-payment cap, daily cap, expiry, paused flag, day index and
amount spent that day. `pay(to, amount, purpose)` may be called only by the agent. The day is
`slot_time / 86_400_000` (UTC days). When the day changes, spent resets to zero. The contract
checks the rules above in a fixed order and rejects with the first failing reason. Only the
owner may change the policy, pause, or withdraw. Purpose is capped at 128 bytes.

## Honesty rules

- `PREREGISTRATION.md` lists every acceptance check and its pass line before any testnet run.
  Its SHA-256 is recorded in `docs/EVIDENCE.md`. Later changes are new versions, never edits.
- Every transaction claimed in the docs has a CCDScan testnet link and is in `docs/data/` or `deploy/`.
- Refusals are shown at the same size as accepted payments.
- Anything not tested on chain is labelled shadow/untested.
- Testnet only. The CLI refuses any network other than testnet. No real money is spent.
- Keys stay in `/workspace/secrets/trustline/` (outside the repo) and are never printed.
- Built with AI-assisted coding; the README says so.

## Visual style

Technical-report feel: plain paper, ink, hairlines, numbers in tables, figures with captions.

- Paper `#F6F4EE`, ink `#1A1C1E`, muted `#5B6066`, hairline `#D5D2C8`.
- One accent: `#1F4E8C` (ledger blue), used for links and at most two marks per section.
  Dark banner companion `#8FB3E8`, used only on the dark banner and the dark page theme.
  Refused rows use ink with a struck mark, not a second colour.
- Fonts: Source Serif 4 for titles, IBM Plex Sans for text, IBM Plex Mono (same family) for
  addresses, hashes, commands and table numbers.
- Type scale (px): 12, 14, 16, 20, 28, 40. Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64.
- Diagrams: editorial SVG, right-angle connectors only, at most 9 nodes, no shadows.
- No gradients, glows, emoji, generic card grids or vague taglines.

## Names

- Project and CLI: `trustline`. Contract: `trustline_policy`.
- Accounts: `owner`, `agent`, `vendor` (an allowlisted recipient), `stranger` (not allowlisted).

## Changes after the first draft

- The live page lives in `docs/` because GitHub Pages serves only `/` or `/docs`.
- Chain access goes through the testnet wallet-proxy and CCDScan over HTTPS, because the
  public gRPC port 20000 is blocked on the build machine's network.
