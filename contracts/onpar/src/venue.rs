use crate::external::{AquariusPoolClient, SoroswapRouterClient};
use crate::types::{Error, VenueKind};
use soroban_sdk::auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation};
use soroban_sdk::{symbol_short, vec, Address, Env, IntoVal};

pub fn quote_in(
    env: &Env,
    kind: VenueKind,
    venue: &Address,
    token_in: &Address,
    token_out: &Address,
    amount_out: i128,
) -> Result<i128, Error> {
    // A venue that errors, or quotes a non-positive input (Soroswap does when the
    // requested output exceeds the reserve), is treated as unavailable.
    let quoted = match kind {
        VenueKind::Soroswap => {
            let router = SoroswapRouterClient::new(env, venue);
            let path = vec![env, token_in.clone(), token_out.clone()];
            match router.try_router_get_amounts_in(&amount_out, &path) {
                Ok(Ok(amounts)) => amounts.first(),
                _ => None,
            }
        }
        VenueKind::Aquarius => {
            let pool = AquariusPoolClient::new(env, venue);
            let (i, o) = pool_indexes(&pool, token_in, token_out)?;
            // The estimate ignores the pool's kill switch; the swap does not.
            if pool.get_is_killed_swap() {
                return Err(Error::VenueUnavailable);
            }
            match pool.try_estimate_swap_strict_receive(&i, &o, &(amount_out as u128)) {
                Ok(Ok(v)) => i128::try_from(v).ok(),
                _ => None,
            }
        }
    };
    match quoted {
        Some(v) if v > 0 => Ok(v),
        _ => Err(Error::VenueUnavailable),
    }
}

/// Buys exactly `amount_out` of `token_out` with at most `amount_in` of `token_in`,
/// both held by this contract.
pub fn swap_exact_out(
    env: &Env,
    kind: VenueKind,
    venue: &Address,
    token_in: &Address,
    token_out: &Address,
    amount_out: i128,
    amount_in: i128,
) -> Result<(), Error> {
    let me = env.current_contract_address();
    match kind {
        VenueKind::Soroswap => {
            let router = SoroswapRouterClient::new(env, venue);
            let pair = router.router_pair_for(token_in, token_out);
            // The router pulls the input from us into the pair, one call deeper.
            authorize_transfer(env, token_in, &me, &pair, amount_in);
            let path = vec![env, token_in.clone(), token_out.clone()];
            router.swap_tokens_for_exact_tokens(
                &amount_out,
                &amount_in,
                &path,
                &me,
                &(env.ledger().timestamp() + 1),
            );
        }
        VenueKind::Aquarius => {
            let pool = AquariusPoolClient::new(env, venue);
            let (i, o) = pool_indexes(&pool, token_in, token_out)?;
            // Aquarius pulls in_max up front and refunds the rest.
            authorize_transfer(env, token_in, &me, venue, amount_in);
            pool.swap_strict_receive(&me, &i, &o, &(amount_out as u128), &(amount_in as u128));
        }
    }
    Ok(())
}

fn pool_indexes(
    pool: &AquariusPoolClient,
    token_in: &Address,
    token_out: &Address,
) -> Result<(u32, u32), Error> {
    let tokens = pool.get_tokens();
    let i = tokens
        .first_index_of(token_in)
        .ok_or(Error::TokenNotInPool)?;
    let o = tokens
        .first_index_of(token_out)
        .ok_or(Error::TokenNotInPool)?;
    Ok((i, o))
}

fn authorize_transfer(env: &Env, token: &Address, from: &Address, to: &Address, amount: i128) {
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: token.clone(),
                fn_name: symbol_short!("transfer"),
                args: (from.clone(), to.clone(), amount).into_val(env),
            },
            sub_invocations: vec![env],
        }),
    ]);
}
