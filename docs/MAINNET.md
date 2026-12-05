# Path to mainnet

Nothing in this repository runs on mainnet. This is the plan, in the order it would happen.

## 1. Same contract, real limits (weeks 1 to 2)

- Make a verifiable build (`cargo concordium build --verifiable`) so anyone can match the
  deployed module to this source.
- External review of `contract/src/lib.rs`. It is about 250 lines with no upgrade path and no
  admin key beyond the owner, which keeps the review small.
- Owner keys in the Concordium wallet (browser or mobile) instead of a seed file; the CLI signs
  only for the agent.
- Deploy to mainnet and register the agent in the mainnet Agent Registry `<10082,0>`; the
  Agent Card format is already the mainnet one.

## 2. Stablecoin limits (weeks 2 to 4)

Most agent spending is priced in fiat. Concordium protocol-level tokens (for example EURR)
are moved with token-update transactions rather than contract calls, so the contract cannot
hold them the same way it holds CCD. Two options, to be tested in that order:

- a CIS-2 wrapper the contract can hold and pay out, or
- the contract keeps only the policy and signs approvals, and payments are sponsored
  transactions (Protocol 10) that the facilitator settles only with a valid approval.

## 3. Payments other agents can accept (weeks 4 to 6)

- x402: the agent answers a `402` by asking the policy contract to pay the seller's `payTo`,
  then passes the transaction to the seller. The facilitator's existing identity check on
  the seller and the badge check on the agent cover both sides.
- Sponsored fees, so the owner does not need to keep CCD on the agent account.

## 4. Who would use it

- People who let an agent buy small things (API credits, data, bookings) and want a hard
  limit the agent cannot talk its way around.
- Services that sell to agents and want to know, before they deliver, that a verified person
  stands behind the agent and how much it may spend.

## Risks

- Testnet fees in this demo were 6 to 13 test CCD per call; mainnet fees are set by the chain's
  energy price and have to be measured before any pricing claim.
- One agent per contract instance; a factory or multi-agent map is needed for scale.
- A UTC day is a blunt window. A rolling 24-hour window is a contract change.
