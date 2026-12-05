//! Integration tests: run the compiled module on a local chain simulator.
use concordium_smart_contract_testing::*;
use concordium_std::{AccountAddress, Amount, Timestamp};
use trustline_policy::*;

const OWNER: AccountAddress = AccountAddress([1; 32]);
const AGENT: AccountAddress = AccountAddress([2; 32]);
const VENDOR: AccountAddress = AccountAddress([3; 32]);
const STRANGER: AccountAddress = AccountAddress([4; 32]);
const ACC_FUNDS: Amount = Amount::from_ccd(10_000);
const SIGNER: Signer = Signer::with_one_key();
const T0: u64 = 1_765_000_000_000; // a fixed slot time in ms
const ENERGY: Energy = Energy { energy: 50_000 };

fn policy() -> Policy {
    Policy {
        agent: AGENT,
        per_payment_cap: Amount::from_ccd(5),
        daily_cap: Amount::from_ccd(8),
        expiry: Timestamp::from_timestamp_millis(T0 + 7 * DAY_MS),
        allowlist: vec![VENDOR],
    }
}

fn setup() -> (Chain, ContractAddress) {
    let mut chain = Chain::builder().block_time(Timestamp::from_timestamp_millis(T0)).build().unwrap();
    for a in [OWNER, AGENT, VENDOR, STRANGER] {
        chain.create_account(Account::new(a, ACC_FUNDS));
    }
    let module = module_load_v1("dist/trustline_policy.wasm.v1").expect("build the module first");
    let deployed = chain.module_deploy_v1(SIGNER, OWNER, module).unwrap();
    let init = chain
        .contract_init(SIGNER, OWNER, ENERGY, InitContractPayload {
            amount: Amount::from_ccd(20),
            mod_ref: deployed.module_reference,
            init_name: OwnedContractName::new_unchecked("init_trustline_policy".into()),
            param: OwnedParameter::from_serial(&policy()).unwrap(),
        })
        .unwrap();
    (chain, init.contract_address)
}

fn call<P: concordium_std::Serial>(
    chain: &mut Chain,
    c: ContractAddress,
    who: AccountAddress,
    name: &str,
    p: &P,
) -> Result<ContractInvokeSuccess, ContractInvokeError> {
    chain.contract_update(SIGNER, who, Address::Account(who), ENERGY, UpdateContractPayload {
        amount: Amount::zero(),
        address: c,
        receive_name: OwnedReceiveName::new_unchecked(format!("trustline_policy.{name}")),
        message: OwnedParameter::from_serial(p).unwrap(),
    })
}

fn pay(chain: &mut Chain, c: ContractAddress, who: AccountAddress, to: AccountAddress, ccd: u64) -> Result<ContractInvokeSuccess, ContractInvokeError> {
    call(chain, c, who, "pay", &PayParam { to, amount: Amount::from_ccd(ccd), purpose: "test".into() })
}

fn reason(e: ContractInvokeError) -> Error {
    let code = match e.kind {
        ContractInvokeErrorKind::ExecutionError { failure_kind: InvokeFailure::ContractReject { code, .. } } => code,
        other => panic!("unexpected failure {other:?}"),
    };
    // Reject codes are -1, -2, ... in declaration order.
    let all = [
        Error::ParseParams, Error::NotAgent, Error::Paused, Error::Expired, Error::RecipientNotAllowed,
        Error::OverPaymentCap, Error::OverDailyCap, Error::InsufficientFunds, Error::PurposeTooLong,
        Error::NotOwner, Error::InvalidPolicy, Error::TransferFailed, Error::ZeroAmount, Error::LogFull,
        Error::LogMalformed,
    ];
    all.into_iter().nth((-code - 1) as usize).unwrap()
}

#[test]
fn allowed_payment_moves_funds_and_logs() {
    let (mut chain, c) = setup();
    let before = chain.account_balance_available(VENDOR).unwrap();
    let r = pay(&mut chain, c, AGENT, VENDOR, 3).expect("allowed");
    assert_eq!(chain.account_balance_available(VENDOR).unwrap(), before + Amount::from_ccd(3));
    assert_eq!(chain.contract_balance(c).unwrap(), Amount::from_ccd(17));
    assert!(r.events().any(|(_, evs)| !evs.is_empty()));
}

#[test]
fn only_the_agent_can_pay() {
    let (mut chain, c) = setup();
    assert_eq!(reason(pay(&mut chain, c, STRANGER, VENDOR, 1).unwrap_err()), Error::NotAgent);
    assert_eq!(reason(pay(&mut chain, c, OWNER, VENDOR, 1).unwrap_err()), Error::NotAgent);
}

#[test]
fn recipient_must_be_allowlisted() {
    let (mut chain, c) = setup();
    assert_eq!(reason(pay(&mut chain, c, AGENT, STRANGER, 1).unwrap_err()), Error::RecipientNotAllowed);
}

#[test]
fn per_payment_cap() {
    let (mut chain, c) = setup();
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 6).unwrap_err()), Error::OverPaymentCap);
    pay(&mut chain, c, AGENT, VENDOR, 5).expect("exactly the cap is allowed");
}

#[test]
fn daily_cap_and_reset_next_day() {
    let (mut chain, c) = setup();
    pay(&mut chain, c, AGENT, VENDOR, 5).unwrap();
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 4).unwrap_err()), Error::OverDailyCap);
    pay(&mut chain, c, AGENT, VENDOR, 3).expect("5 + 3 = 8 is exactly the daily cap");
    chain.tick_block_time(Duration::from_millis(DAY_MS)).unwrap();
    pay(&mut chain, c, AGENT, VENDOR, 5).expect("a new UTC day resets the total");
}

#[test]
fn expiry_stops_the_agent() {
    let (mut chain, c) = setup();
    chain.tick_block_time(Duration::from_millis(7 * DAY_MS)).unwrap();
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 1).unwrap_err()), Error::Expired);
}

#[test]
fn pause_and_resume() {
    let (mut chain, c) = setup();
    assert_eq!(reason(call(&mut chain, c, AGENT, "setPaused", &true).unwrap_err()), Error::NotOwner);
    call(&mut chain, c, OWNER, "setPaused", &true).unwrap();
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 1).unwrap_err()), Error::Paused);
    call(&mut chain, c, OWNER, "setPaused", &false).unwrap();
    pay(&mut chain, c, AGENT, VENDOR, 1).unwrap();
}

#[test]
fn only_owner_changes_policy_or_withdraws() {
    let (mut chain, c) = setup();
    let mut p = policy();
    p.per_payment_cap = Amount::from_ccd(8);
    assert_eq!(reason(call(&mut chain, c, AGENT, "setPolicy", &p).unwrap_err()), Error::NotOwner);
    assert_eq!(reason(call(&mut chain, c, AGENT, "withdraw", &Amount::from_ccd(1)).unwrap_err()), Error::NotOwner);
    call(&mut chain, c, OWNER, "setPolicy", &p).unwrap();
    pay(&mut chain, c, AGENT, VENDOR, 8).expect("new cap applies");
    call(&mut chain, c, OWNER, "withdraw", &Amount::from_ccd(12)).unwrap();
    assert_eq!(chain.contract_balance(c).unwrap(), Amount::zero());
}

#[test]
fn invalid_policy_is_refused() {
    let (mut chain, c) = setup();
    let mut p = policy();
    p.per_payment_cap = Amount::from_ccd(9); // above the daily cap
    assert_eq!(reason(call(&mut chain, c, OWNER, "setPolicy", &p).unwrap_err()), Error::InvalidPolicy);
}

#[test]
fn insufficient_funds_and_zero_amount() {
    let (mut chain, c) = setup();
    call(&mut chain, c, OWNER, "withdraw", &Amount::from_ccd(18)).unwrap();
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 3).unwrap_err()), Error::InsufficientFunds);
    assert_eq!(reason(pay(&mut chain, c, AGENT, VENDOR, 0).unwrap_err()), Error::ZeroAmount);
}

#[test]
fn purpose_is_capped() {
    let (mut chain, c) = setup();
    let long = "x".repeat(MAX_PURPOSE + 1);
    let r = call(&mut chain, c, AGENT, "pay", &PayParam { to: VENDOR, amount: Amount::from_ccd(1), purpose: long });
    assert_eq!(reason(r.unwrap_err()), Error::PurposeTooLong);
}
