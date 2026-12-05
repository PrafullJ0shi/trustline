# trustline_policy contract

Rust, `concordium-std` 11, built with `cargo-concordium` 5.0 for `wasm32v1-none`.
Source: `contract/src/lib.rs`. Deployed module: `deploy/trustline_policy.wasm.v1`
(reference `0c992a365ab4df5d2d6003ff90285452900e559dbb461f18e9642f150d4851c1`, schema embedded).
Testnet instance: `<13262,0>`.

## State

| Field | Type | Meaning |
| --- | --- | --- |
| owner | AccountAddress | account that created the instance |
| policy.agent | AccountAddress | the only account allowed to call `pay` |
| policy.per_payment_cap | Amount | largest single payment |
| policy.daily_cap | Amount | largest total per UTC day |
| policy.expiry | Timestamp | after this, every payment is refused |
| policy.allowlist | Vec<AccountAddress> (max 16) | allowed recipients |
| paused | bool | owner's stop switch |
| day, spent_today | u64, Amount | UTC day index (`slot_time / 86 400 000`) and its total |
| payments | u64 | number of successful payments |

## Entrypoints

| Entrypoint | Who | Effect |
| --- | --- | --- |
| `init(Policy)` payable | anyone (becomes owner) | creates the instance, logs `PolicySet` and `Deposited` |
| `pay(PayParam{to, amount, purpose})` | agent only | checks the rules, transfers, logs `Paid` |
| `check(PayParam)` | anyone, read-only | would this payment pass right now? |
| `setPolicy(Policy)` | owner | replaces the policy, logs `PolicySet` |
| `setPaused(bool)` | owner | pause or resume, logs `PausedSet` |
| `deposit()` payable | anyone | adds funds, logs `Deposited` |
| `withdraw(Amount)` | owner | returns funds to the owner, logs `Withdrawn` |
| `view()` | anyone, read-only | full state and balance |

## Rule order in `pay`

The first failing rule is the reject reason. The chain reports it as a negative code.

| Order | Rule | Code |
| --- | --- | --- |
| 1 | sender is `policy.agent` | -2 NotAgent |
| 2 | not paused | -3 Paused |
| 3 | `slot_time < expiry` | -4 Expired |
| 4 | `to` in allowlist | -5 RecipientNotAllowed |
| 5 | amount > 0 | -13 ZeroAmount |
| 6 | amount <= per-payment cap | -6 OverPaymentCap |
| 7 | spent today + amount <= daily cap | -7 OverDailyCap |
| 8 | amount <= contract balance | -8 InsufficientFunds |
| 9 | purpose <= 128 bytes | -9 PurposeTooLong |

Other codes: -1 ParseParams, -10 NotOwner, -11 InvalidPolicy (per-payment cap above daily cap,
zero cap, or more than 16 recipients), -12 TransferFailed, -14 LogFull, -15 LogMalformed.

## Events

Tag byte, then fields in Concordium `Serial` layout (little-endian):
`0 PolicySet(Policy)`, `1 Paid{to, amount, purpose, day, spent_today, payment_no}`,
`2 PausedSet(bool)`, `3 Withdrawn(Amount)`, `4 Deposited(Amount)`.
`cli/src/codec.js` decodes them; CCDScan shows them per transaction.

## Known limits

- One agent per instance. Several agents means several instances.
- The policy is replaced as a whole; there is no partial update.
- A refused call costs the caller a transaction fee. That deters probing but also means a
  buggy agent burns fees; the agent predicts the outcome first (see `cli/src/policy.js`).
