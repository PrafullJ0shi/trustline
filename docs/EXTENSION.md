# trustline policy extension for the Agent Card

The Agent Card (`docs/agent-card.json`, served at
`https://prafullj0shi.github.io/trustline/agent-card.json`) carries the Verified by Concordium
badge extension, built with the Agent Registry MCP tool `build_agent_card`, and one more
A2A extension that points at the spending policy:

```json
{
  "uri": "https://github.com/PrafullJ0shi/trustline/blob/main/docs/EXTENSION.md",
  "required": false,
  "params": {
    "policyContract": "ccd:4221332d34e1694168c2a0c0b3fd0f27:13262.0",
    "moduleRef": "0c992a365ab4df5d2d6003ff90285452900e559dbb461f18e9642f150d4851c1",
    "payEntrypoint": "trustline_policy.pay",
    "viewEntrypoint": "trustline_policy.view",
    "registryMetadataKey": "trustlinePolicy"
  }
}
```

The same contract reference is stored on chain in the agent's CIS-8004 metadata under the key
`trustlinePolicy`. A verifier should:

1. Check the badge (`/v1/check-badge/{badge}` or the MCP tool `check_badge`).
2. Read `policyContract` from the card and `trustlinePolicy` from the registry; they must match.
3. Check that the policy contract's creator is the badge's owner account.
4. Read the limits from the contract (`view`, or replay its `PolicySet` events).

The card's SHA-256 is pinned on chain. Editing `docs/agent-card.json` without re-pinning
(`node cli/scripts/register-agent.mjs pin`) makes the badge invalid.
