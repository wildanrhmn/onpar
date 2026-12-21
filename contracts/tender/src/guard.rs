use crate::external::OracleClient;
use crate::storage;
use crate::types::{Error, Guard};
use soroban_sdk::{Address, Env};

pub const PRICE_DECIMALS: u32 = 14;
const BPS: i128 = 10_000;

/// USD price of `token` normalized to PRICE_DECIMALS, plus its oracle timestamp.
pub fn usd_price(env: &Env, token: &Address, guard: &Guard) -> Result<(i128, u64), Error> {
    let feed = storage::feed(env, token).ok_or(Error::NoFeed)?;
    let oracle = OracleClient::new(env, &feed.oracle);
    let data = oracle.lastprice(&feed.asset).ok_or(Error::NoFeed)?;
    if data.price <= 0 {
        return Err(Error::NoFeed);
    }
    let now = env.ledger().timestamp();
    if now > data.timestamp.saturating_add(guard.max_price_age) {
        return Err(Error::StalePrice);
    }
    let price = rescale(data.price, oracle.decimals(), PRICE_DECIMALS)?;
    Ok((price, data.timestamp))
}

fn rescale(value: i128, from: u32, to: u32) -> Result<i128, Error> {
    if from == to {
        return Ok(value);
    }
    if from > to {
        Ok(value / pow10(from - to)?)
    } else {
        value.checked_mul(pow10(to - from)?).ok_or(Error::InvalidAmount)
    }
}

fn pow10(exp: u32) -> Result<i128, Error> {
    10i128.checked_pow(exp).ok_or(Error::InvalidAmount)
}

/// Input amount that is worth exactly `amount_out` at oracle prices (rounded up).
pub fn fair_amount_in(
    amount_out: i128,
    price_out: i128,
    decimals_out: u32,
    price_in: i128,
    decimals_in: u32,
) -> Result<i128, Error> {
    let num = amount_out
        .checked_mul(price_out)
        .and_then(|v| v.checked_mul(pow10(decimals_in).ok()?))
        .ok_or(Error::InvalidAmount)?;
    let den = price_in
        .checked_mul(pow10(decimals_out)?)
        .ok_or(Error::InvalidAmount)?;
    Ok((num + den - 1) / den)
}

/// How much more than fair the payer would spend, in basis points (negative = better than fair).
pub fn deviation_bps(amount_in: i128, fair_in: i128) -> i128 {
    (amount_in - fair_in) * BPS / fair_in
}

pub fn within(amount_in: i128, fair_in: i128, max_deviation_bps: u32) -> bool {
    amount_in * BPS <= fair_in * (BPS + max_deviation_bps as i128)
}
