use crate::types::{DataKey, Feed, Guard, Invoice, Payment, VenueKind};
use soroban_sdk::{Address, Env};

fn bump_instance(env: &Env) {
    let max = env.storage().max_ttl();
    env.storage().instance().extend_ttl(max / 2, max);
}

fn bump(env: &Env, key: &DataKey) {
    let max = env.storage().max_ttl();
    env.storage().persistent().extend_ttl(key, max / 2, max);
}

pub fn admin(env: &Env) -> Address {
    bump_instance(env);
    env.storage().instance().get(&DataKey::Admin).unwrap()
}

pub fn set_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&DataKey::Admin, admin);
}

pub fn guard(env: &Env) -> Guard {
    env.storage().instance().get(&DataKey::Guard).unwrap()
}

pub fn set_guard(env: &Env, guard: &Guard) {
    env.storage().instance().set(&DataKey::Guard, guard);
}

pub fn next_id(env: &Env) -> u64 {
    let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
    env.storage().instance().set(&DataKey::NextId, &(id + 1));
    bump_instance(env);
    id
}

pub fn feed(env: &Env, token: &Address) -> Option<Feed> {
    let key = DataKey::Feed(token.clone());
    let feed = env.storage().persistent().get(&key);
    if feed.is_some() {
        bump(env, &key);
    }
    feed
}

pub fn set_feed(env: &Env, token: &Address, feed: &Feed) {
    let key = DataKey::Feed(token.clone());
    env.storage().persistent().set(&key, feed);
    bump(env, &key);
}

pub fn remove_feed(env: &Env, token: &Address) {
    env.storage().persistent().remove(&DataKey::Feed(token.clone()));
}

pub fn venue(env: &Env, venue: &Address) -> Option<VenueKind> {
    let key = DataKey::Venue(venue.clone());
    let kind = env.storage().persistent().get(&key);
    if kind.is_some() {
        bump(env, &key);
    }
    kind
}

pub fn set_venue(env: &Env, venue: &Address, kind: VenueKind) {
    let key = DataKey::Venue(venue.clone());
    env.storage().persistent().set(&key, &kind);
    bump(env, &key);
}

pub fn remove_venue(env: &Env, venue: &Address) {
    env.storage().persistent().remove(&DataKey::Venue(venue.clone()));
}

pub fn invoice(env: &Env, id: u64) -> Option<Invoice> {
    let key = DataKey::Invoice(id);
    let inv = env.storage().persistent().get(&key);
    if inv.is_some() {
        bump(env, &key);
    }
    inv
}

pub fn set_invoice(env: &Env, id: u64, invoice: &Invoice) {
    let key = DataKey::Invoice(id);
    env.storage().persistent().set(&key, invoice);
    bump(env, &key);
}

pub fn payment(env: &Env, id: u64) -> Option<Payment> {
    env.storage().persistent().get(&DataKey::Payment(id))
}

pub fn set_payment(env: &Env, id: u64, payment: &Payment) {
    let key = DataKey::Payment(id);
    env.storage().persistent().set(&key, payment);
    bump(env, &key);
}
