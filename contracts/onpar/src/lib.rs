#![no_std]

mod events;
mod external;
mod guard;
mod storage;
mod types;
mod venue;

#[cfg(test)]
mod test;

use events::*;
use soroban_sdk::{
    contract, contractimpl, token, Address, BytesN, ContractExecutable, Env, String,
};
pub use types::*;

const MAX_REFERENCE_LEN: u32 = 64;
// The loosest guard an admin may set: 20% over fair, prices up to an hour old.
const GUARD_DEVIATION_CAP_BPS: u32 = 2_000;
const GUARD_PRICE_AGE_CAP: u64 = 3_600;

#[contract]
pub struct Onpar;

#[contractimpl]
impl Onpar {
    pub fn __constructor(env: Env, admin: Address, guard: Guard) -> Result<(), Error> {
        check_guard(&guard)?;
        storage::set_admin(&env, &admin);
        storage::set_guard(&env, &guard);
        Ok(())
    }

    // ---- admin ----

    /// Two-step handover: the new admin must accept, so a typo can't lock the contract.
    pub fn propose_admin(env: Env, new_admin: Address) {
        storage::admin(&env).require_auth();
        storage::set_pending_admin(&env, &new_admin);
        AdminProposed { admin: new_admin }.publish(&env);
    }

    pub fn accept_admin(env: Env) -> Result<(), Error> {
        let pending = storage::pending_admin(&env).ok_or(Error::NoPendingAdmin)?;
        pending.require_auth();
        storage::set_admin(&env, &pending);
        storage::clear_pending_admin(&env);
        AdminChanged { admin: pending }.publish(&env);
        Ok(())
    }

    pub fn set_guard(env: Env, guard: Guard) -> Result<(), Error> {
        storage::admin(&env).require_auth();
        check_guard(&guard)?;
        storage::set_guard(&env, &guard);
        GuardSet::from(&guard).publish(&env);
        Ok(())
    }

    pub fn set_feed(env: Env, token: Address, oracle: Address, asset: Asset) {
        storage::admin(&env).require_auth();
        storage::set_feed(
            &env,
            &token,
            &Feed {
                oracle: oracle.clone(),
                asset: asset.clone(),
            },
        );
        FeedSet {
            token,
            oracle,
            asset,
        }
        .publish(&env);
    }

    pub fn remove_feed(env: Env, token: Address) {
        storage::admin(&env).require_auth();
        storage::remove_feed(&env, &token);
        FeedRemoved { token }.publish(&env);
    }

    pub fn set_venue(env: Env, venue: Address, kind: VenueKind) {
        storage::admin(&env).require_auth();
        storage::set_venue(&env, &venue, kind);
        VenueSet { venue, kind }.publish(&env);
    }

    pub fn remove_venue(env: Env, venue: Address) {
        storage::admin(&env).require_auth();
        storage::remove_venue(&env, &venue);
        VenueRemoved { venue }.publish(&env);
    }

    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        storage::admin(&env).require_auth();
        Upgraded {
            wasm_hash: wasm_hash.clone(),
        }
        .publish(&env);
        env.deployer()
            .update_current_contract(ContractExecutable::Wasm(wasm_hash));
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
        // Only admin-listed assets can be invoiced, so a look-alike token
        // (e.g. "USDC" from another issuer) can't be used to fool payers.
        if storage::feed(&env, &token).is_none() {
            return Err(Error::UnsupportedToken);
        }
        let id = storage::next_id(&env);
        storage::set_invoice(
            &env,
            id,
            &Invoice {
                merchant: merchant.clone(),
                token: token.clone(),
                amount,
                reference: reference.clone(),
                expires_at,
                status: Status::Open,
            },
        );
        InvoiceCreated {
            id,
            merchant,
            token,
            amount,
            reference,
            expires_at,
        }
        .publish(&env);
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
    pub fn quote(
        env: Env,
        id: u64,
        token_in: Address,
        venue: Option<Address>,
    ) -> Result<Quote, Error> {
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

        // Close the invoice before any external call.
        inv.status = Status::Paid;
        storage::set_invoice(&env, id, &inv);

        let direct = token_in == inv.token;
        let (spent, received) = if direct {
            token::Client::new(&env, &inv.token).transfer(&payer, &inv.merchant, &inv.amount);
            (inv.amount, inv.amount)
        } else {
            let v = venue.as_ref().ok_or(Error::UnknownVenue)?;
            swap_and_settle(&env, &inv, &payer, &token_in, v, q.amount_in, max_in)?
        };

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
            amount_out: received,
        }
        .publish(&env);
        Ok(spent)
    }

    // ---- views ----

    pub fn invoice(env: Env, id: u64) -> Result<Invoice, Error> {
        storage::invoice(&env, id).ok_or(Error::InvoiceNotFound)
    }

    pub fn invoice_count(env: Env) -> u64 {
        storage::invoice_count(&env)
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
    if guard.max_deviation_bps > GUARD_DEVIATION_CAP_BPS
        || guard.max_price_age == 0
        || guard.max_price_age > GUARD_PRICE_AGE_CAP
    {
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

fn build_quote(
    env: &Env,
    inv: &Invoice,
    token_in: &Address,
    venue: Option<&Address>,
) -> Result<Quote, Error> {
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

/// Pulls `max_in` (the amount the payer signed for) so small price moves between
/// signing and inclusion don't break the payer's authorization. The venue may use
/// at most `quoted_in`, which already passed the guard; the rest is refunded.
/// Returns what the payer spent and what the merchant received.
fn swap_and_settle(
    env: &Env,
    inv: &Invoice,
    payer: &Address,
    token_in: &Address,
    venue: &Address,
    quoted_in: i128,
    max_in: i128,
) -> Result<(i128, i128), Error> {
    let kind = storage::venue(env, venue).ok_or(Error::UnknownVenue)?;
    let me = env.current_contract_address();
    let tin = token::Client::new(env, token_in);
    let tout = token::Client::new(env, &inv.token);

    tin.transfer(payer, &me, &max_in);
    let in_before = tin.balance(&me);
    let out_before = tout.balance(&me);

    venue::swap_exact_out(
        env, kind, venue, token_in, &inv.token, inv.amount, quoted_in,
    )?;

    let received = tout.balance(&me) - out_before;
    if received < inv.amount {
        return Err(Error::ShortDelivery);
    }
    let spent = in_before - tin.balance(&me);
    if spent > quoted_in {
        return Err(Error::Slippage);
    }

    // Any over-delivery goes to the merchant: they hold a trustline for this
    // token, the payer might not.
    tout.transfer(&me, &inv.merchant, &received);
    tin.transfer(&me, payer, &(max_in - spent));
    Ok((spent, received))
}
