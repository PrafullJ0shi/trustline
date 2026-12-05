# Reproduce on testnet

Everything goes through HTTPS (port 443): the Concordium testnet wallet-proxy for nonces,
submission and status, CCDScan's GraphQL API for contract state, and the Agent Registry MCP
service for registry parameters. No node and no gRPC port are needed.

Keys: a 24-word seed is created in `TRUSTLINE_SECRETS` (default `/workspace/secrets/trustline`,
set it to any folder outside the repo). It is never printed or committed.

```bash
cd cli
npm install
node scripts/setup-identity.mjs     # test identity from "Test IDP (Personal)", fictional attributes
node scripts/create-accounts.mjs    # owner, agent, vendor, stranger
node scripts/faucet.mjs owner agent stranger
node scripts/deploy.mjs             # module + policy instance -> deploy/testnet.json
node bin/trustline.js demo          # the preregistered rows -> docs/data/run-v1.json
node scripts/register-agent.mjs register
node scripts/register-agent.mjs card   # then host docs/agent-card.json
node scripts/register-agent.mjs pin
node bin/trustline.js check <badge>
```

On Windows, run the same commands in PowerShell; set the secrets folder with
`$env:TRUSTLINE_SECRETS = "$HOME\trustline-secrets"`.

Building the contract needs Rust (stable) with the `wasm32v1-none` target and
`cargo-concordium` 5.0 (prebuilt binaries on the concordium-smart-contract-tools releases page).
