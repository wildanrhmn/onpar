#![no_std]

mod external;
mod guard;
mod storage;
mod types;
mod venue;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractevent, contractimpl, token, Address, BytesN, ContractExecutable, Env, String};
pub use types::*;

const MAX_REFERENCE_LEN: u32 = 64;
const MAX_DEVIATION_BPS: u32 = 2_000;

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceCreated {
    #[topic]
    pub id: u64,
    #[topic]
    pub merchant: Address,
    pub token: Address,
    pub amount: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoicePaid {
    #[topic]
    pub id: u64,
    #[topic]
    pub merchant: Address,
    pub payer: Address,
    pub token_in: Address,
    pub amount_in: i128,
    pub fair_in: i128,
    pub token_out: Address,
    pub amount_out: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceCancelled {
    #[topic]
    pub id: u64,
}

#[contract]
pub struct Tender;

#[contractimpl]
impl Tender {
    pub fn __constructor(env: Env, admin: Address, guard: Guard) -> Result<(), Error> {
        check_guard(&guard)?;
        storage::set_admin(&env, &admin);
        storage::set_guard(&env, &guard);
        Ok(())
    }

    // ---- admin ----

    pub fn set_admin(env: Env, new_admin: Address) {
        storage::admin(&env).require_auth();
        storage::set_admin(&env, &new_admin);
    }

    pub fn set_guard(env: Env, guard: Guard) -> Result<(), Error> {
        storage::admin(&env).require_auth();
        check_guard(&guard)?;
        storage::set_guard(&env, &guard);
        Ok(())
    }

    pub fn set_feed(env: Env, token: Address, oracle: Address, asset: Asset) {
        storage::admin(&env).require_auth();
        storage::set_feed(&env, &token, &Feed { oracle, asset });
    }

    pub fn remove_feed(env: Env, token: Address) {
        storage::admin(&env).require_auth();
        storage::remove_feed(&env, &token);
    }

    pub fn set_venue(env: Env, venue: Address, kind: VenueKind) {
        storage::admin(&env).require_auth();
        storage::set_venue(&env, &venue, kind);
    }

    pub fn remove_venue(env: Env, venue: Address) {
        storage::admin(&env).require_auth();
        storage::remove_venue(&env, &venue);
    }

    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        storage::admin(&env).require_auth();
        env.deployer().update_current_contract(ContractExecutable::Wasm(wasm_hash));
    }

    // ---- merchant ----

    /// `expires_at` is a unix timestamp; 0 means the invoice never expires.
    pub fn create_invoice(
        env: Env,
        merchant: Address,
        token: Address,
        amount: i128,
        reference: String,
        expires_at: u64,
    ) -> Result<u64, Error> {
        merchant.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if reference.len() > MAX_REFERENCE_LEN {
            return Err(Error::ReferenceTooLong);
        }
        if expires_at != 0 && expires_at <= env.ledger().timestamp() {
            return Err(Error::InvoiceExpired);
        }
        let id = storage::next_id(&env);
        storage::set_invoice(
            &env,
            id,
            &Invoice {
                merchant: merchant.clone(),
                token: token.clone(),
                amount,
                reference,
                expires_at,
                status: Status::Open,
            },
        );
        InvoiceCreated { id, merchant, token, amount, expires_at }.publish(&env);
        Ok(id)
    }

    pub fn cancel_invoice(env: Env, id: u64) -> Result<(), Error> {
        let mut inv = storage::invoice(&env, id).ok_or(Error::InvoiceNotFound)?;
        inv.merchant.require_auth();
        if inv.status != Status::Open {
            return Err(Error::InvoiceNotOpen);
        }
        inv.status = Status::Cancelled;
        storage::set_invoice(&env, id, &inv);
        InvoiceCancelled { id }.publish(&env);
        Ok(())
    }

    // ---- payer ----

    /// What paying invoice `id` with `token_in` through `venue` costs right now,
    /// and how that compares to the oracle-fair amount.
    pub fn quote(env: Env, id: u64, token_in: Address, venue: Option<Address>) -> Result<Quote, Error> {
        let inv = open_invoice(&env, id)?;
        build_quote(&env, &inv, &token_in, venue.as_ref())
    }

    /// Pays invoice `id`. The merchant receives exactly the invoiced amount;
    /// the payer spends at most `max_in` of `token_in`, and never more than
    /// the guard allows above the oracle-fair amount.
    pub fn pay(
        env: Env,
        id: u64,
        payer: Address,
        token_in: Address,
        venue: Option<Address>,
        max_in: i128,
    ) -> Result<i128, Error> {
        payer.require_auth();
        let mut inv = open_invoice(&env, id)?;
        if max_in <= 0 {
            return Err(Error::InvalidAmount);
        }
        let q = build_quote(&env, &inv, &token_in, venue.as_ref())?;
        if !q.within_guard {
            return Err(Error::PriceGuard);
        }
        if q.amount_in > max_in {
            return Err(Error::Slippage);
        }

        let direct = token_in == inv.token;
        let spent = if direct {
            token::Client::new(&env, &inv.token).transfer(&payer, &inv.merchant, &inv.amount);
            inv.amount
        } else {
            let v = venue.as_ref().ok_or(Error::UnknownVenue)?;
            swap_and_settle(&env, &inv, &payer, &token_in, v, q.amount_in)?
        };

        inv.status = Status::Paid;
        storage::set_invoice(&env, id, &inv);
        storage::set_payment(
            &env,
            id,
            &Payment {
                payer: payer.clone(),
                token_in: token_in.clone(),
                amount_in: spent,
                fair_in: q.fair_in,
                venue: if direct { None } else { venue },
                paid_at: env.ledger().timestamp(),
            },
        );
        InvoicePaid {
            id,
            merchant: inv.merchant,
            payer,
            token_in,
            amount_in: spent,
            fair_in: q.fair_in,
            token_out: inv.token,
            amount_out: inv.amount,
        }
        .publish(&env);
        Ok(spent)
    }

    // ---- views ----

    pub fn invoice(env: Env, id: u64) -> Result<Invoice, Error> {
        storage::invoice(&env, id).ok_or(Error::InvoiceNotFound)
    }

    pub fn payment(env: Env, id: u64) -> Option<Payment> {
        storage::payment(&env, id)
    }

    pub fn admin(env: Env) -> Address {
        storage::admin(&env)
    }

    pub fn guard(env: Env) -> Guard {
        storage::guard(&env)
    }

    pub fn feed(env: Env, token: Address) -> Option<Feed> {
        storage::feed(&env, &token)
    }

    pub fn venue(env: Env, venue: Address) -> Option<VenueKind> {
        storage::venue(&env, &venue)
    }
}

fn check_guard(guard: &Guard) -> Result<(), Error> {
    if guard.max_deviation_bps > MAX_DEVIATION_BPS || guard.max_price_age == 0 {
        return Err(Error::InvalidGuard);
    }
    Ok(())
}

fn open_invoice(env: &Env, id: u64) -> Result<Invoice, Error> {
    let inv = storage::invoice(env, id).ok_or(Error::InvoiceNotFound)?;
    if inv.status != Status::Open {
        return Err(Error::InvoiceNotOpen);
    }
    if inv.expires_at != 0 && env.ledger().timestamp() > inv.expires_at {
        return Err(Error::InvoiceExpired);
    }
    Ok(inv)
}

fn build_quote(env: &Env, inv: &Invoice, token_in: &Address, venue: Option<&Address>) -> Result<Quote, Error> {
    if *token_in == inv.token {
        return Ok(Quote {
            amount_in: inv.amount,
            fair_in: inv.amount,
            deviation_bps: 0,
            oldest_price_at: env.ledger().timestamp(),
            within_guard: true,
        });
    }
    let venue = venue.ok_or(Error::UnknownVenue)?;
    let kind = storage::venue(env, venue).ok_or(Error::UnknownVenue)?;
    let g = storage::guard(env);
    let (price_out, t_out) = guard::usd_price(env, &inv.token, &g)?;
    let (price_in, t_in) = guard::usd_price(env, token_in, &g)?;
    let fair_in = guard::fair_amount_in(
        inv.amount,
        price_out,
        token::Client::new(env, &inv.token).decimals(),
        price_in,
        token::Client::new(env, token_in).decimals(),
    )?;
    let amount_in = venue::quote_in(env, kind, venue, token_in, &inv.token, inv.amount)?;
    Ok(Quote {
        amount_in,
        fair_in,
        deviation_bps: guard::deviation_bps(amount_in, fair_in),
        oldest_price_at: t_out.min(t_in),
        within_guard: guard::within(amount_in, fair_in, g.max_deviation_bps),
    })
}

fn swap_and_settle(
    env: &Env,
    inv: &Invoice,
    payer: &Address,
    token_in: &Address,
    venue: &Address,
    amount_in: i128,
) -> Result<i128, Error> {
    let kind = storage::venue(env, venue).ok_or(Error::UnknownVenue)?;
    let me = env.current_contract_address();
    let tin = token::Client::new(env, token_in);
    let tout = token::Client::new(env, &inv.token);

    tin.transfer(payer, &me, &amount_in);
    let in_before = tin.balance(&me);
    let out_before = tout.balance(&me);

    venue::swap_exact_out(env, kind, venue, token_in, &inv.token, inv.amount, amount_in)?;

    let received = tout.balance(&me) - out_before;
    if received < inv.amount {
        return Err(Error::ShortDelivery);
    }
    let spent = in_before - tin.balance(&me);
    if spent > amount_in {
        return Err(Error::Slippage);
    }

    tout.transfer(&me, &inv.merchant, &inv.amount);
    if amount_in > spent {
        tin.transfer(&me, payer, &(amount_in - spent));
    }
    if received > inv.amount {
        tout.transfer(&me, payer, &(received - inv.amount));
    }
    Ok(spent)
}
