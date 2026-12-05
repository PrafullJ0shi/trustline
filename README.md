<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.png">
  <img alt="trustline: spending limits for an AI agent, enforced by a smart contract on Concordium testnet" src="docs/assets/banner-light.png">
</picture>

[![contract tests](https://img.shields.io/badge/contract_tests-11_passing-1F4E8C)](docs/data/contract-tests.txt)
[![testnet contract](https://img.shields.io/badge/testnet-contract_13262,0-1F4E8C)](https://testnet.ccdscan.io/?dcount=1&dentity=contract&dcontractAddressIndex=13262&dcontractAddressSubIndex=0)
[![agent badge](https://img.shields.io/badge/agent_badge-valid-1F4E8C)](https://agent-registry-mcp.concordium.com/v1/check-badge/JyP9YNvJ2ZBoVtrc28XGZ)
[![preregistered](https://img.shields.io/badge/checks-preregistered_10%2F10-1F4E8C)](docs/EVIDENCE.md)
[![license](https://img.shields.io/badge/license-MIT-5B6066)](LICENSE)

trustline gives an AI agent a budget it cannot break. The owner sets the limits in a smart
contract on Concordium and funds it. The agent holds no spending money: its only way to pay is
to ask the contract, and the contract pays only when every rule holds. Anyone who deals with the
agent can check its Verified by Concordium badge and read the same limits from the chain.

Live page: https://prafullj0shi.github.io/trustline/

## What it does

| Rule (checked in this order) | Testnet value | Refusal code |
| --- | --- | --- |
| Caller is the agent account | `4UrFWy4p…TkRi` | -2 NotAgent |
| Owner has not paused it | running | -3 Paused |
| Policy has not expired | 2027-01-31 UTC | -4 Expired |
| Recipient on the allowlist | 1 vendor | -5 RecipientNotAllowed |
| Amount within per-payment cap | 5 CCD | -6 OverPaymentCap |
| Today's total within daily cap | 8 CCD | -7 OverDailyCap |

Preregistered run on testnet ([evidence](docs/EVIDENCE.md)): 3 payments made, 7 calls refused
by the contract on chain, and the agent's own prediction matched the chain on 10 of 10. The
contract went from 20 to 14 CCD; the vendor received exactly 6.

![Owner funds the policy contract and mints the agent badge; the agent can only send pay requests; the contract pays the allowlisted vendor; a counterparty checks the badge and reads the contract log.](docs/assets/architecture.png)

## Concordium parts used

- **Smart contract** (`concordium-std`, Rust): `trustline_policy`, instance `<13262,0>`.
- **Concordium ID**: every account here was opened from an identity issued by the testnet
  identity provider; the owner behind the badge is such an account.
- **Agent Registry** (CIS-8004 `<12802,0>`): agent token 1774, badge `JyP9YNvJ2ZBoVtrc28XGZ`,
  on-chain metadata key `trustlinePolicy` pointing to the policy contract.
- **Agent Card + Verified by Concordium badge**, built with the hosted **Agent Registry MCP
  service**, plus a small extension that names the policy contract ([docs/EXTENSION.md](docs/EXTENSION.md)).

## Install

Needs Node 20 or newer. Works the same in PowerShell on Windows.

```bash
git clone https://github.com/PrafullJ0shi/trustline
cd trustline/cli
npm install
node bin/trustline.js check JyP9YNvJ2ZBoVtrc28XGZ   # read-only, no keys needed
```

To run your own instance (test identity, accounts, faucet, deploy, demo) see
[docs/TESTNET.md](docs/TESTNET.md). Keys go to a folder outside the repository.

## Commands

| Command | What it does |
| --- | --- |
| `trustline check <badge>` | badge valid? which policy contract? created by the badge owner? current limits, payments, refusals |
| `trustline status` | contract balance, events, refused calls |
| `trustline pay <to> <ccd> <purpose>` | agent asks the contract to pay |
| `trustline pause` / `resume` | owner stops or restarts the agent |
| `trustline demo` | runs the preregistered rows |

## Repository

| Path | Contents |
| --- | --- |
| `contract/` | Rust contract and 11 integration tests |
| `cli/` | agent, owner and check commands (Node, `@concordium/web-sdk`), 10 tests |
| `deploy/` | deployed module, contract and registry records |
| `docs/` | live page, [contract reference](docs/CONTRACT.md), [evidence](docs/EVIDENCE.md), [path to mainnet](docs/MAINNET.md), [roadmap](docs/ROADMAP.md) |
| `PREREGISTRATION.md` | acceptance checks, committed before the run |

## Not tested yet

x402 payments through the contract, stablecoin limits, zero-knowledge proofs about the owner,
and a UTC day rollover on chain are shadow/untested. All four demo accounts come from one test
identity with fictional attributes. Testnet only; the CLI refuses other networks.

## Credits

Built by Prafull Joshi for the Concordium Trusted Agents Hackathon (Encode Club), with
AI-assisted coding. MIT licence.
