extern crate std;

use crate::{Asset, Error, Guard, Onpar, OnparClient, PriceData, Status, VenueKind};
use soroban_sdk::testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke};
use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, token, vec, Address, Env, IntoVal, String,
    Symbol, Vec,
};

// ---------- mocks ----------

#[contracttype]
enum MockKey {
    Price(Symbol),
    Rate,
    Tokens,
    Killed,
    // How much more (or, negative, less) the pool delivers than was asked for.
    Delivery,
}

#[contract]
struct MockOracle;

#[contractimpl]
impl MockOracle {
    pub fn set(env: Env, sym: Symbol, price: i128, timestamp: u64) {
        env.storage()
            .instance()
            .set(&MockKey::Price(sym), &PriceData { price, timestamp });
    }
    pub fn decimals(_env: Env) -> u32 {
        14
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        match asset {
            Asset::Other(sym) => env.storage().instance().get(&MockKey::Price(sym)),
            Asset::Stellar(_) => None,
        }
    }
}

// Rate is input units per 1_000_000 output units.
fn in_for(env: &Env, amount_out: i128) -> i128 {
    let rate: i128 = env.storage().instance().get(&MockKey::Rate).unwrap();
    (amount_out * rate + 999_999) / 1_000_000
}

/// Pulls input from `to` into itself (as Soroswap's router pulls into the pair).
#[contract]
struct MockRouter;

#[contractimpl]
impl MockRouter {
    pub fn set_rate(env: Env, rate: i128) {
        env.storage().instance().set(&MockKey::Rate, &rate);
    }
    pub fn router_get_amounts_in(env: Env, amount_out: i128, _path: Vec<Address>) -> Vec<i128> {
        let rate: i128 = env.storage().instance().get(&MockKey::Rate).unwrap();
        if rate < 0 {
            return vec![&env, -1, amount_out];
        }
        vec![&env, in_for(&env, amount_out), amount_out]
    }
    pub fn router_pair_for(env: Env, _a: Address, _b: Address) -> Address {
        env.current_contract_address()
    }
    pub fn swap_tokens_for_exact_tokens(
        env: Env,
        amount_out: i128,
        amount_in_max: i128,
        path: Vec<Address>,
        to: Address,
        deadline: u64,
    ) -> Vec<i128> {
        to.require_auth();
        assert!(deadline > env.ledger().timestamp(), "deadline expired");
        let amount_in = in_for(&env, amount_out);
        assert!(amount_in <= amount_in_max);
        let me = env.current_contract_address();
        token::Client::new(&env, &path.get(0).unwrap()).transfer(&to, &me, &amount_in);
        token::Client::new(&env, &path.get(1).unwrap()).transfer(&me, &to, &amount_out);
        vec![&env, amount_in, amount_out]
    }
}

/// Pulls in_max from `user` and refunds the rest (as Aquarius pools do).
#[contract]
struct MockPool;

#[contractimpl]
impl MockPool {
    pub fn setup(env: Env, tokens: Vec<Address>, rate: i128) {
        env.storage().instance().set(&MockKey::Tokens, &tokens);
        env.storage().instance().set(&MockKey::Rate, &rate);
    }
    pub fn get_tokens(env: Env) -> Vec<Address> {
        env.storage().instance().get(&MockKey::Tokens).unwrap()
    }
    pub fn kill(env: Env) {
        env.storage().instance().set(&MockKey::Killed, &true);
    }
    pub fn set_delivery(env: Env, delta: i128) {
        env.storage().instance().set(&MockKey::Delivery, &delta);
    }
    pub fn get_is_killed_swap(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&MockKey::Killed)
            .unwrap_or(false)
    }
    pub fn estimate_swap_strict_receive(
        env: Env,
        _in_idx: u32,
        _out_idx: u32,
        out_amount: u128,
    ) -> u128 {
        let rate: i128 = env.storage().instance().get(&MockKey::Rate).unwrap();
        assert!(rate >= 0, "not enough liquidity");
        in_for(&env, out_amount as i128) as u128
    }
    pub fn swap_strict_receive(
        env: Env,
        user: Address,
        in_idx: u32,
        out_idx: u32,
        out_amount: u128,
        in_max: u128,
    ) -> u128 {
        user.require_auth();
        let tokens = Self::get_tokens(env.clone());
        let amount_in = in_for(&env, out_amount as i128);
        assert!(amount_in as u128 <= in_max);
        let me = env.current_contract_address();
        let tin = token::Client::new(&env, &tokens.get(in_idx).unwrap());
        tin.transfer(&user, &me, &(in_max as i128));
        let delta: i128 = env
            .storage()
            .instance()
            .get(&MockKey::Delivery)
            .unwrap_or(0);
        token::Client::new(&env, &tokens.get(out_idx).unwrap()).transfer(
            &me,
            &user,
            &(out_amount as i128 + delta),
        );
        if in_max as i128 > amount_in {
            tin.transfer(&me, &user, &(in_max as i128 - amount_in));
        }
        amount_in as u128
    }
}

// ---------- fixture ----------

const NOW: u64 = 1_800_000_000;
const ONE: i128 = 10_000_000; // 1 unit at 7 decimals
const USD: i128 = 100_000_000_000_000; // 1.0 at 14 decimals

struct Setup<'a> {
    env: Env,
    onpar: OnparClient<'a>,
    oracle: MockOracleClient<'a>,
    router: Address,
    pool: Address,
    usdc: Address,
    eurc: Address,
    merchant: Address,
    payer: Address,
}

fn mint(env: &Env, token: &Address, to: &Address, amount: i128) {
    token::StellarAssetClient::new(env, token).mint(to, &amount);
}

fn balance(env: &Env, token: &Address, who: &Address) -> i128 {
    token::Client::new(env, token).balance(who)
}

/// EUR = 1.08 USD. Venues quote 1.0854 USDC per EURC (+0.5%) unless changed.
fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.ledger().set_timestamp(NOW);
    let admin = Address::generate(&env);
    let issuer = Address::generate(&env);
    let usdc = env
        .register_stellar_asset_contract_v2(issuer.clone())
        .address();
    let eurc = env.register_stellar_asset_contract_v2(issuer).address();

    let oracle_id = env.register(MockOracle, ());
    let oracle = MockOracleClient::new(&env, &oracle_id);
    oracle.set(&symbol_short!("USDC"), &USD, &NOW);
    oracle.set(&symbol_short!("EUR"), &(USD * 108 / 100), &NOW);

    env.mock_all_auths();
    let router = env.register(MockRouter, ());
    MockRouterClient::new(&env, &router).set_rate(&1_085_400);
    let pool = env.register(MockPool, ());
    MockPoolClient::new(&env, &pool).setup(&vec![&env, usdc.clone(), eurc.clone()], &1_085_400);
    for venue in [&router, &pool] {
        mint(&env, &eurc, venue, 1_000 * ONE);
        mint(&env, &usdc, venue, 1_000 * ONE);
    }

    let guard = Guard {
        max_deviation_bps: 100,
        max_price_age: 900,
    };
    let onpar_id = env.register(Onpar, (admin.clone(), guard));
    let onpar = OnparClient::new(&env, &onpar_id);
    onpar.set_feed(&usdc, &oracle_id, &Asset::Other(symbol_short!("USDC")));
    onpar.set_feed(&eurc, &oracle_id, &Asset::Other(symbol_short!("EUR")));
    onpar.set_venue(&router, &VenueKind::Soroswap);
    onpar.set_venue(&pool, &VenueKind::Aquarius);

    let merchant = Address::generate(&env);
    let payer = Address::generate(&env);
    mint(&env, &usdc, &payer, 500 * ONE);
    mint(&env, &eurc, &payer, 500 * ONE);
    env.set_auths(&[]);

    Setup {
        env,
        onpar,
        oracle,
        router,
        pool,
        usdc,
        eurc,
        merchant,
        payer,
    }
}

fn invoice(s: &Setup, amount: i128, expires_at: u64) -> u64 {
    s.env.mock_all_auths();
    let id = s.onpar.create_invoice(
        &s.merchant,
        &s.eurc,
        &amount,
        &String::from_str(&s.env, "INV-1"),
        &expires_at,
    );
    s.env.set_auths(&[]);
    id
}

// ---------- tests ----------

#[test]
fn pays_in_same_token_directly() {
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    s.env.mock_all_auths();
    let spent = s.onpar.pay(&id, &s.payer, &s.eurc, &None, &(100 * ONE));
    assert_eq!(spent, 100 * ONE);
    assert_eq!(balance(&s.env, &s.eurc, &s.merchant), 100 * ONE);
    assert_eq!(s.onpar.invoice(&id).status, Status::Paid);
    assert_eq!(s.onpar.payment(&id).unwrap().venue, None);
}

#[test]
fn pays_through_aquarius_with_exact_merchant_amount() {
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    let q = s.onpar.quote(&id, &s.usdc, &Some(s.pool.clone()));
    assert_eq!(q.amount_in, 1_085_400_000);
    assert_eq!(q.fair_in, 1_080_000_000);
    assert_eq!(q.deviation_bps, 50);
    assert!(q.within_guard);

    s.env.mock_all_auths();
    let spent = s
        .onpar
        .pay(&id, &s.payer, &s.usdc, &Some(s.pool.clone()), &(110 * ONE));
    assert_eq!(spent, q.amount_in);
    assert_eq!(balance(&s.env, &s.eurc, &s.merchant), 100 * ONE);
    assert_eq!(balance(&s.env, &s.usdc, &s.payer), 500 * ONE - spent);
    assert_eq!(balance(&s.env, &s.usdc, &s.onpar.address), 0);
    assert_eq!(balance(&s.env, &s.eurc, &s.onpar.address), 0);
    let p = s.onpar.payment(&id).unwrap();
    assert_eq!((p.amount_in, p.fair_in), (spent, q.fair_in));
}

#[test]
fn pays_through_soroswap() {
    let s = setup();
    let id = invoice(&s, 25 * ONE, 0);
    s.env.mock_all_auths();
    let spent = s
        .onpar
        .pay(&id, &s.payer, &s.usdc, &Some(s.router.clone()), &(30 * ONE));
    assert_eq!(spent, 271_350_000);
    assert_eq!(balance(&s.env, &s.eurc, &s.merchant), 25 * ONE);
    assert_eq!(balance(&s.env, &s.usdc, &s.onpar.address), 0);
}

/// Only the payer signs; the contract must authorize the venues' nested pulls itself.
#[test]
fn nested_venue_auth_is_handled_by_the_contract() {
    for venue_is_pool in [true, false] {
        let s = setup();
        let id = invoice(&s, 10 * ONE, 0);
        let venue = if venue_is_pool {
            s.pool.clone()
        } else {
            s.router.clone()
        };
        let max_in: i128 = 11 * ONE;
        let pay_args = (
            id,
            s.payer.clone(),
            s.usdc.clone(),
            Some(venue.clone()),
            max_in,
        )
            .into_val(&s.env);
        let pull_args = (s.payer.clone(), s.onpar.address.clone(), max_in).into_val(&s.env);
        s.env.mock_auths(&[MockAuth {
            address: &s.payer,
            invoke: &MockAuthInvoke {
                contract: &s.onpar.address,
                fn_name: "pay",
                args: pay_args,
                sub_invokes: &[MockAuthInvoke {
                    contract: &s.usdc,
                    fn_name: "transfer",
                    args: pull_args,
                    sub_invokes: &[],
                }],
            },
        }]);
        s.onpar.pay(&id, &s.payer, &s.usdc, &Some(venue), &max_in);
        assert_eq!(balance(&s.env, &s.eurc, &s.merchant), 10 * ONE);
        assert_eq!(balance(&s.env, &s.usdc, &s.payer), 500 * ONE - 108_540_000);
    }
}

/// The payer signs once; the pool moves before inclusion. As long as the new
/// price is within max_in and the guard, the signed payment still goes through.
#[test]
fn price_move_after_signing_stays_valid() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    let quoted = s.onpar.quote(&id, &s.usdc, &Some(s.pool.clone())).amount_in;
    let max_in = quoted * 10_050 / 10_000;

    MockPoolClient::new(&s.env, &s.pool)
        .setup(&vec![&s.env, s.usdc.clone(), s.eurc.clone()], &1_088_000);
    let pay_args = (
        id,
        s.payer.clone(),
        s.usdc.clone(),
        Some(s.pool.clone()),
        max_in,
    )
        .into_val(&s.env);
    let pull_args = (s.payer.clone(), s.onpar.address.clone(), max_in).into_val(&s.env);
    s.env.mock_auths(&[MockAuth {
        address: &s.payer,
        invoke: &MockAuthInvoke {
            contract: &s.onpar.address,
            fn_name: "pay",
            args: pay_args,
            sub_invokes: &[MockAuthInvoke {
                contract: &s.usdc,
                fn_name: "transfer",
                args: pull_args,
                sub_invokes: &[],
            }],
        },
    }]);
    let spent = s
        .onpar
        .pay(&id, &s.payer, &s.usdc, &Some(s.pool.clone()), &max_in);
    assert_eq!(spent, 108_800_000);
    assert_eq!(balance(&s.env, &s.usdc, &s.payer), 500 * ONE - spent);
    assert_eq!(balance(&s.env, &s.usdc, &s.onpar.address), 0);
}

#[test]
fn guard_rejects_overpriced_venue() {
    let s = setup();
    MockPoolClient::new(&s.env, &s.pool)
        .setup(&vec![&s.env, s.usdc.clone(), s.eurc.clone()], &1_100_000);
    let id = invoice(&s, 100 * ONE, 0);
    let q = s.onpar.quote(&id, &s.usdc, &Some(s.pool.clone()));
    assert_eq!(q.deviation_bps, 185);
    assert!(!q.within_guard);
    s.env.mock_all_auths();
    let res = s.onpar.try_pay(
        &id,
        &s.payer,
        &s.usdc,
        &Some(s.pool.clone()),
        &(1_000 * ONE),
    );
    assert_eq!(res, Err(Ok(Error::PriceGuard)));
    assert_eq!(balance(&s.env, &s.usdc, &s.payer), 500 * ONE);
    assert_eq!(s.onpar.invoice(&id).status, Status::Open);
}

#[test]
fn cheaper_than_fair_is_allowed() {
    let s = setup();
    MockRouterClient::new(&s.env, &s.router).set_rate(&900_000);
    let id = invoice(&s, 10 * ONE, 0);
    let q = s.onpar.quote(&id, &s.usdc, &Some(s.router.clone()));
    assert!(q.deviation_bps < 0 && q.within_guard);
}

#[test]
fn rejects_stale_price() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    s.env.ledger().set_timestamp(NOW + 901);
    s.oracle.set(&symbol_short!("USDC"), &USD, &(NOW + 900));
    let res = s.onpar.try_quote(&id, &s.usdc, &Some(s.pool.clone()));
    assert_eq!(res, Err(Ok(Error::StalePrice)));
}

#[test]
fn rejects_bad_oracle_data() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    s.oracle.set(&symbol_short!("USDC"), &USD, &(NOW + 1));
    assert_eq!(
        s.onpar.try_quote(&id, &s.usdc, &Some(s.pool.clone())),
        Err(Ok(Error::InvalidPrice))
    );
    s.oracle.set(&symbol_short!("USDC"), &0, &NOW);
    assert_eq!(
        s.onpar.try_quote(&id, &s.usdc, &Some(s.pool.clone())),
        Err(Ok(Error::InvalidPrice))
    );
}

#[test]
fn rejects_when_quote_exceeds_payer_max() {
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    s.env.mock_all_auths();
    let res = s
        .onpar
        .try_pay(&id, &s.payer, &s.usdc, &Some(s.pool.clone()), &(108 * ONE));
    assert_eq!(res, Err(Ok(Error::Slippage)));
}

#[test]
fn rejects_unknown_venue_and_missing_feed() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    let stranger = Address::generate(&s.env);
    assert_eq!(
        s.onpar.try_quote(&id, &s.usdc, &Some(stranger)),
        Err(Ok(Error::UnknownVenue))
    );
    assert_eq!(
        s.onpar.try_quote(&id, &s.usdc, &None),
        Err(Ok(Error::UnknownVenue))
    );

    let other = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address();
    assert_eq!(
        s.onpar.try_quote(&id, &other, &Some(s.pool.clone())),
        Err(Ok(Error::NoFeed))
    );
}

#[test]
fn invoice_lifecycle() {
    let s = setup();
    assert_eq!(s.onpar.invoice_count(), 0);
    let id = invoice(&s, 10 * ONE, NOW + 60);
    assert_eq!(id, 1);
    assert_eq!(invoice(&s, 5 * ONE, 0), 2);
    assert_eq!(s.onpar.invoice_count(), 2);

    s.env.mock_all_auths();
    s.onpar.pay(&id, &s.payer, &s.eurc, &None, &(10 * ONE));
    assert_eq!(
        s.onpar.try_pay(&id, &s.payer, &s.eurc, &None, &(10 * ONE)),
        Err(Ok(Error::InvoiceNotOpen))
    );
    assert_eq!(
        s.onpar.try_cancel_invoice(&id),
        Err(Ok(Error::InvoiceNotOpen))
    );

    s.onpar.cancel_invoice(&2);
    assert_eq!(s.onpar.invoice(&2).status, Status::Cancelled);

    let late = s.onpar.create_invoice(
        &s.merchant,
        &s.eurc,
        &ONE,
        &String::from_str(&s.env, ""),
        &(NOW + 10),
    );
    s.env.ledger().set_timestamp(NOW + 11);
    assert_eq!(
        s.onpar.try_pay(&late, &s.payer, &s.eurc, &None, &ONE),
        Err(Ok(Error::InvoiceExpired))
    );
    assert_eq!(s.onpar.try_invoice(&99), Err(Ok(Error::InvoiceNotFound)));
}

#[test]
fn rejects_bad_invoice_input() {
    let s = setup();
    s.env.mock_all_auths();
    let r = String::from_str(&s.env, "x");
    assert_eq!(
        s.onpar.try_create_invoice(&s.merchant, &s.eurc, &0, &r, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.onpar
            .try_create_invoice(&s.merchant, &s.eurc, &ONE, &r, &NOW),
        Err(Ok(Error::InvoiceExpired))
    );
    let long = String::from_str(&s.env, &"a".repeat(65));
    assert_eq!(
        s.onpar
            .try_create_invoice(&s.merchant, &s.eurc, &ONE, &long, &0),
        Err(Ok(Error::ReferenceTooLong))
    );
    let fake_usdc = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address();
    assert_eq!(
        s.onpar
            .try_create_invoice(&s.merchant, &fake_usdc, &ONE, &r, &0),
        Err(Ok(Error::UnsupportedToken))
    );
}

#[test]
fn admin_functions_require_admin() {
    let s = setup();
    let res = s
        .onpar
        .try_set_venue(&Address::generate(&s.env), &VenueKind::Aquarius);
    assert!(res.is_err());
    s.env.mock_all_auths();
    for bad in [
        Guard {
            max_deviation_bps: 5_000,
            max_price_age: 900,
        },
        Guard {
            max_deviation_bps: 100,
            max_price_age: 0,
        },
        Guard {
            max_deviation_bps: 100,
            max_price_age: 86_400,
        },
    ] {
        assert_eq!(s.onpar.try_set_guard(&bad), Err(Ok(Error::InvalidGuard)));
    }
}

#[test]
fn fair_amount_handles_decimals() {
    use crate::guard::fair_amount_in;
    // 100 EUR-token (7 dp) at 1.08 paid with a 6 dp USD token at 1.00 -> 108.000000
    assert_eq!(
        fair_amount_in(100 * ONE, USD * 108 / 100, 7, USD, 6),
        Ok(108_000_000)
    );
    // rounds up in the payer-pays direction
    assert_eq!(fair_amount_in(1, USD * 108 / 100, 7, USD, 7), Ok(2));
    assert_eq!(
        fair_amount_in(i128::MAX / 2, USD, 7, USD, 7),
        Err(Error::Overflow)
    );
    // 100 units of a 7 dp token paid with an 18 dp token at the same price
    assert_eq!(
        fair_amount_in(100 * ONE, USD, 7, USD, 18),
        Ok(100 * 10i128.pow(18))
    );
    // and the other way round
    assert_eq!(
        fair_amount_in(100 * 10i128.pow(18), USD, 18, USD, 7),
        Ok(100 * ONE)
    );
}

#[test]
fn broken_venue_quotes_are_unavailable() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    MockRouterClient::new(&s.env, &s.router).set_rate(&-1);
    MockPoolClient::new(&s.env, &s.pool).setup(&vec![&s.env, s.usdc.clone(), s.eurc.clone()], &-1);
    for venue in [&s.router, &s.pool] {
        let res = s.onpar.try_quote(&id, &s.usdc, &Some(venue.clone()));
        assert_eq!(res, Err(Ok(Error::VenueUnavailable)));
    }
}

#[test]
fn killed_pool_is_unavailable() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    MockPoolClient::new(&s.env, &s.pool).kill();
    assert_eq!(
        s.onpar.try_quote(&id, &s.usdc, &Some(s.pool.clone())),
        Err(Ok(Error::VenueUnavailable))
    );
}

#[test]
fn rejects_token_not_in_pool() {
    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    let xlm = s
        .env
        .register_stellar_asset_contract_v2(Address::generate(&s.env))
        .address();
    s.env.mock_all_auths();
    s.onpar.set_feed(
        &xlm,
        &s.oracle.address,
        &Asset::Other(symbol_short!("USDC")),
    );
    assert_eq!(
        s.onpar.try_quote(&id, &xlm, &Some(s.pool.clone())),
        Err(Ok(Error::TokenNotInPool))
    );
}

#[test]
fn huge_venue_quote_is_rejected_not_trapped() {
    use crate::guard::{deviation_bps, within};
    assert!(!within(i128::MAX / 2, 1_000, 100));
    assert!(within(1_010, 1_000, 100));
    assert!(!within(1_011, 1_000, 100));
    assert_eq!(deviation_bps(i128::MAX, 1), i128::MAX);

    let s = setup();
    let id = invoice(&s, 10 * ONE, 0);
    MockRouterClient::new(&s.env, &s.router).set_rate(&(i128::MAX / (100 * ONE)));
    let q = s.onpar.quote(&id, &s.usdc, &Some(s.router.clone()));
    assert!(!q.within_guard);
}

#[test]
fn admin_handover_needs_acceptance() {
    let s = setup();
    let old = s.onpar.admin();
    let next = Address::generate(&s.env);
    assert_eq!(s.onpar.try_accept_admin(), Err(Ok(Error::NoPendingAdmin)));
    s.env.mock_all_auths();
    s.onpar.propose_admin(&next);
    assert_eq!(s.onpar.admin(), old);
    s.onpar.accept_admin();
    assert_eq!(s.env.auths()[0].0, next);
    assert_eq!(s.onpar.admin(), next);
    assert_eq!(s.onpar.try_accept_admin(), Err(Ok(Error::NoPendingAdmin)));
}

#[test]
fn config_changes_are_published() {
    use soroban_sdk::testutils::Events as _;
    let s = setup();
    s.env.mock_all_auths();
    let venue = Address::generate(&s.env);
    s.onpar.set_venue(&venue, &VenueKind::Aquarius);
    assert_eq!(s.env.events().all().events().len(), 1);
    s.onpar.remove_venue(&venue);
    s.onpar.set_guard(&Guard {
        max_deviation_bps: 50,
        max_price_age: 600,
    });
    assert_eq!(s.env.events().all().events().len(), 1);
    assert_eq!(s.onpar.guard().max_deviation_bps, 50);
}

#[test]
fn invoices_are_kept_for_a_month_not_the_network_max() {
    use soroban_sdk::testutils::storage::Persistent as _;
    let s = setup();
    let id = invoice(&s, ONE, 0);
    let ttl = s.env.as_contract(&s.onpar.address, || {
        s.env
            .storage()
            .persistent()
            .get_ttl(&crate::DataKey::Invoice(id))
    });
    assert_eq!(ttl, 30 * 17_280);
}

#[test]
fn short_delivery_pays_nothing() {
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    MockPoolClient::new(&s.env, &s.pool).set_delivery(&-1);
    s.env.mock_all_auths();
    let paid = s
        .onpar
        .try_pay(&id, &s.payer, &s.usdc, &Some(s.pool.clone()), &(110 * ONE));
    assert_eq!(paid, Err(Ok(Error::ShortDelivery)));
    assert_eq!(balance(&s.env, &s.usdc, &s.payer), 500 * ONE);
    assert_eq!(s.onpar.invoice(&id).status, Status::Open);
}

#[test]
fn over_delivery_goes_to_the_merchant_and_is_reported() {
    use soroban_sdk::{testutils::Events as _, Event as _};
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    MockPoolClient::new(&s.env, &s.pool).set_delivery(&7);
    s.env.mock_all_auths();
    let spent = s
        .onpar
        .pay(&id, &s.payer, &s.usdc, &Some(s.pool.clone()), &(110 * ONE));
    // events().all() covers only the latest call, so check it before reading balances.
    let emitted = s.env.events().all().filter_by_contract(&s.onpar.address);
    let paid = crate::events::InvoicePaid {
        id,
        merchant: s.merchant.clone(),
        payer: s.payer.clone(),
        token_in: s.usdc.clone(),
        amount_in: spent,
        fair_in: 1_080_000_000,
        token_out: s.eurc.clone(),
        amount_out: 100 * ONE + 7,
    };
    assert!(emitted
        .events()
        .contains(&paid.to_xdr(&s.env, &s.onpar.address)));
    assert_eq!(balance(&s.env, &s.eurc, &s.merchant), 100 * ONE + 7);
}

#[test]
fn reading_a_payment_keeps_it_as_long_as_its_invoice() {
    use soroban_sdk::testutils::{storage::Persistent as _, Ledger as _};
    let s = setup();
    let id = invoice(&s, 100 * ONE, 0);
    s.env.mock_all_auths();
    s.onpar.pay(&id, &s.payer, &s.eurc, &None, &(100 * ONE));
    let ttl = || {
        s.env.as_contract(&s.onpar.address, || {
            s.env
                .storage()
                .persistent()
                .get_ttl(&crate::DataKey::Payment(id))
        })
    };
    s.env
        .ledger()
        .with_mut(|l| l.sequence_number += 20 * 17_280);
    assert_eq!(ttl(), 10 * 17_280);
    assert!(s.onpar.payment(&id).is_some());
    assert_eq!(ttl(), 30 * 17_280);
}
