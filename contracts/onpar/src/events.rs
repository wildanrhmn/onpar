use crate::types::{Asset, Guard, VenueKind};
use soroban_sdk::{contractevent, Address, BytesN, String};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceCreated {
    #[topic]
    pub id: u64,
    #[topic]
    pub merchant: Address,
    pub token: Address,
    pub amount: i128,
    pub reference: String,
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

// ---- configuration changes, so the setup is auditable on-chain ----

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FeedSet {
    #[topic]
    pub token: Address,
    pub oracle: Address,
    pub asset: Asset,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FeedRemoved {
    #[topic]
    pub token: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VenueSet {
    #[topic]
    pub venue: Address,
    pub kind: VenueKind,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VenueRemoved {
    #[topic]
    pub venue: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GuardSet {
    pub max_deviation_bps: u32,
    pub max_price_age: u64,
}

impl From<&Guard> for GuardSet {
    fn from(g: &Guard) -> Self {
        GuardSet {
            max_deviation_bps: g.max_deviation_bps,
            max_price_age: g.max_price_age,
        }
    }
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdminProposed {
    #[topic]
    pub admin: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdminChanged {
    #[topic]
    pub admin: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Upgraded {
    pub wasm_hash: BytesN<32>,
}
