use soroban_sdk::{contracterror, contracttype, Address, String, Symbol};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Feed {
    pub oracle: Address,
    pub asset: Asset,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum VenueKind {
    Soroswap,
    Aquarius,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Guard {
    pub max_deviation_bps: u32,
    pub max_price_age: u64,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Paid,
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Invoice {
    pub merchant: Address,
    pub token: Address,
    pub amount: i128,
    pub reference: String,
    pub expires_at: u64,
    pub status: Status,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub payer: Address,
    pub token_in: Address,
    pub amount_in: i128,
    pub fair_in: i128,
    pub venue: Option<Address>,
    pub paid_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quote {
    pub amount_in: i128,
    pub fair_in: i128,
    pub deviation_bps: i128,
    pub oldest_price_at: u64,
    pub within_guard: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    PendingAdmin,
    Guard,
    NextId,
    Feed(Address),
    Venue(Address),
    Invoice(u64),
    Payment(u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvoiceNotFound = 2,
    InvoiceNotOpen = 3,
    InvoiceExpired = 4,
    NoFeed = 5,
    StalePrice = 6,
    UnknownVenue = 7,
    PriceGuard = 8,
    Slippage = 9,
    ShortDelivery = 10,
    InvalidGuard = 11,
    ReferenceTooLong = 12,
    TokenNotInPool = 13,
    VenueUnavailable = 14,
    UnsupportedToken = 15,
    NoPendingAdmin = 16,
    InvalidPrice = 17,
    Overflow = 18,
}
