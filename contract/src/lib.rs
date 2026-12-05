//! trustline_policy: an owner-set spending policy for one AI agent account.
//!
//! The owner funds the contract and names an agent account. The agent cannot move the funds
//! itself; it can only call `pay`, and the contract pays only when every rule holds:
//! caller is the agent, policy not paused, not expired, recipient allowlisted, amount within
//! the per-payment cap, and amount plus today's spending within the daily cap.
//! Rules are checked in that order and the first failure is the reject reason.
#![no_std]
use concordium_std::*;

/// Maximum number of allowlisted recipients.
pub const MAX_ALLOWLIST: usize = 16;
/// Maximum length of the purpose string in bytes.
pub const MAX_PURPOSE: usize = 128;
/// One UTC day in milliseconds.
pub const DAY_MS: u64 = 86_400_000;

/// The owner's policy for the agent.
#[derive(Serialize, SchemaType, Clone, Debug, PartialEq, Eq)]
pub struct Policy {
    pub agent: AccountAddress,
    pub per_payment_cap: Amount,
    pub daily_cap: Amount,
    pub expiry: Timestamp,
    pub allowlist: Vec<AccountAddress>,
}

#[derive(Serialize, SchemaType, Clone, Debug)]
pub struct State {
    pub owner: AccountAddress,
    pub policy: Policy,
    pub paused: bool,
    pub day: u64,
    pub spent_today: Amount,
    pub payments: u64,
}

/// A payment request from the agent.
#[derive(Serialize, SchemaType, Clone, Debug)]
pub struct PayParam {
    pub to: AccountAddress,
    pub amount: Amount,
    pub purpose: String,
}

/// Reject reasons. The chain reports them as negative codes: ParseParams = -1,
/// NotAgent = -2, Paused = -3, Expired = -4, RecipientNotAllowed = -5, OverPaymentCap = -6,
/// OverDailyCap = -7, InsufficientFunds = -8, PurposeTooLong = -9, NotOwner = -10,
/// InvalidPolicy = -11, TransferFailed = -12, ZeroAmount = -13, LogFull = -14, LogMalformed = -15.
#[derive(Debug, PartialEq, Eq, Reject, Serialize, SchemaType)]
pub enum Error {
    #[from(ParseError)]
    ParseParams,
    NotAgent,
    Paused,
    Expired,
    RecipientNotAllowed,
    OverPaymentCap,
    OverDailyCap,
    InsufficientFunds,
    PurposeTooLong,
    NotOwner,
    InvalidPolicy,
    TransferFailed,
    ZeroAmount,
    LogFull,
    LogMalformed,
}

impl From<LogError> for Error {
    fn from(le: LogError) -> Self {
        match le {
            LogError::Full => Error::LogFull,
            LogError::Malformed => Error::LogMalformed,
        }
    }
}

impl From<TransferError> for Error {
    fn from(_: TransferError) -> Self { Error::TransferFailed }
}

#[derive(Serialize, SchemaType, Debug)]
pub struct PaidEvent {
    pub to: AccountAddress,
    pub amount: Amount,
    pub purpose: String,
    pub day: u64,
    pub spent_today: Amount,
    pub payment_no: u64,
}

#[derive(Serialize, SchemaType, Debug)]
pub enum Event {
    PolicySet(Policy),
    Paid(PaidEvent),
    PausedSet(bool),
    Withdrawn(Amount),
    Deposited(Amount),
}

/// What `view` returns.
#[derive(Serialize, SchemaType, Debug)]
pub struct ViewResult {
    pub owner: AccountAddress,
    pub policy: Policy,
    pub paused: bool,
    pub day: u64,
    pub spent_today: Amount,
    pub payments: u64,
    pub balance: Amount,
}

fn validate(p: &Policy) -> Result<(), Error> {
    ensure!(p.allowlist.len() <= MAX_ALLOWLIST, Error::InvalidPolicy);
    ensure!(p.per_payment_cap <= p.daily_cap, Error::InvalidPolicy);
    ensure!(p.per_payment_cap.micro_ccd > 0, Error::InvalidPolicy);
    Ok(())
}

/// Pure rule check shared by `pay` and `check`. Returns the day index and the new spent total.
pub fn evaluate(
    state: &State,
    sender: Address,
    now: Timestamp,
    balance: Amount,
    req: &PayParam,
) -> Result<(u64, Amount), Error> {
    ensure!(sender.matches_account(&state.policy.agent), Error::NotAgent);
    ensure!(!state.paused, Error::Paused);
    ensure!(now < state.policy.expiry, Error::Expired);
    ensure!(state.policy.allowlist.contains(&req.to), Error::RecipientNotAllowed);
    ensure!(req.amount.micro_ccd > 0, Error::ZeroAmount);
    ensure!(req.amount <= state.policy.per_payment_cap, Error::OverPaymentCap);
    let day = now.timestamp_millis() / DAY_MS;
    let spent = if day == state.day { state.spent_today } else { Amount::zero() };
    let new_spent = spent + req.amount;
    ensure!(new_spent <= state.policy.daily_cap, Error::OverDailyCap);
    ensure!(req.amount <= balance, Error::InsufficientFunds);
    ensure!(req.purpose.len() <= MAX_PURPOSE, Error::PurposeTooLong);
    Ok((day, new_spent))
}

#[init(contract = "trustline_policy", parameter = "Policy", event = "Event", payable, enable_logger)]
fn init(ctx: &InitContext, _state_builder: &mut StateBuilder, amount: Amount, logger: &mut Logger) -> InitResult<State> {
    let policy: Policy = ctx.parameter_cursor().get()?;
    validate(&policy).map_err(|_| Reject::from(Error::InvalidPolicy))?;
    logger.log(&Event::PolicySet(policy.clone())).map_err(|_| Reject::from(Error::LogFull))?;
    if amount.micro_ccd > 0 {
        logger.log(&Event::Deposited(amount)).map_err(|_| Reject::from(Error::LogFull))?;
    }
    Ok(State {
        owner: ctx.init_origin(),
        policy,
        paused: false,
        day: 0,
        spent_today: Amount::zero(),
        payments: 0,
    })
}

/// The agent asks the contract to pay `amount` to `to`. Only the agent may call it.
#[receive(contract = "trustline_policy", name = "pay", parameter = "PayParam", error = "Error", mutable, enable_logger)]
fn pay(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<(), Error> {
    let req: PayParam = ctx.parameter_cursor().get()?;
    let now = ctx.metadata().slot_time();
    let balance = host.self_balance();
    let (day, new_spent) = evaluate(host.state(), ctx.sender(), now, balance, &req)?;
    let payment_no = {
        let st = host.state_mut();
        st.day = day;
        st.spent_today = new_spent;
        st.payments += 1;
        st.payments
    };
    host.invoke_transfer(&req.to, req.amount)?;
    logger.log(&Event::Paid(PaidEvent {
        to: req.to,
        amount: req.amount,
        purpose: req.purpose,
        day,
        spent_today: new_spent,
        payment_no,
    }))?;
    Ok(())
}

/// Read-only: would this payment be allowed right now if the agent sent it?
#[receive(contract = "trustline_policy", name = "check", parameter = "PayParam", error = "Error")]
fn check(ctx: &ReceiveContext, host: &Host<State>) -> Result<(), Error> {
    let req: PayParam = ctx.parameter_cursor().get()?;
    let agent = Address::Account(host.state().policy.agent);
    evaluate(host.state(), agent, ctx.metadata().slot_time(), host.self_balance(), &req).map(|_| ())
}

fn only_owner(ctx: &ReceiveContext, st: &State) -> Result<(), Error> {
    ensure!(ctx.sender().matches_account(&st.owner), Error::NotOwner);
    Ok(())
}

/// Owner replaces the policy. Today's spending carries over.
#[receive(contract = "trustline_policy", name = "setPolicy", parameter = "Policy", error = "Error", mutable, enable_logger)]
fn set_policy(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<(), Error> {
    only_owner(ctx, host.state())?;
    let p: Policy = ctx.parameter_cursor().get()?;
    validate(&p)?;
    host.state_mut().policy = p.clone();
    logger.log(&Event::PolicySet(p))?;
    Ok(())
}

/// Owner pauses or resumes the agent.
#[receive(contract = "trustline_policy", name = "setPaused", parameter = "bool", error = "Error", mutable, enable_logger)]
fn set_paused(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<(), Error> {
    only_owner(ctx, host.state())?;
    let paused: bool = ctx.parameter_cursor().get()?;
    host.state_mut().paused = paused;
    logger.log(&Event::PausedSet(paused))?;
    Ok(())
}

/// Anyone may add funds.
#[receive(contract = "trustline_policy", name = "deposit", error = "Error", payable, enable_logger)]
fn deposit(_ctx: &ReceiveContext, _host: &Host<State>, amount: Amount, logger: &mut Logger) -> Result<(), Error> {
    logger.log(&Event::Deposited(amount))?;
    Ok(())
}

/// Owner takes funds back.
#[receive(contract = "trustline_policy", name = "withdraw", parameter = "Amount", error = "Error", mutable, enable_logger)]
fn withdraw(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<(), Error> {
    only_owner(ctx, host.state())?;
    let amount: Amount = ctx.parameter_cursor().get()?;
    ensure!(amount <= host.self_balance(), Error::InsufficientFunds);
    let owner = host.state().owner;
    host.invoke_transfer(&owner, amount)?;
    logger.log(&Event::Withdrawn(amount))?;
    Ok(())
}

#[receive(contract = "trustline_policy", name = "view", return_value = "ViewResult", error = "Error")]
fn view(_ctx: &ReceiveContext, host: &Host<State>) -> Result<ViewResult, Error> {
    let st = host.state();
    Ok(ViewResult {
        owner: st.owner,
        policy: st.policy.clone(),
        paused: st.paused,
        day: st.day,
        spent_today: st.spent_today,
        payments: st.payments,
        balance: host.self_balance(),
    })
}
