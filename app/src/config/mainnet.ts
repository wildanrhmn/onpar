// Stellar mainnet addresses, kept apart from the testnet config so the switch is one file.
// Checked on-chain on 22 Dec 2026: token IDs derived from the Circle issuers, the oracle's
// asset list, and each pool's get_tokens.

export const MAINNET = {
  rpcUrl: "https://mainnet.sorobanrpc.com",
  passphrase: "Public Global Stellar Network ; September 2015",
  // Reflector CEX/DEX feed (USD base, 14 decimals); prices USDC, EURC and XLM as Other(symbol).
  oracle: "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN",
  tokens: {
    USDC: { contract: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", decimals: 7 },
    EURC: { contract: "CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV", decimals: 7 },
    XLM: { contract: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", decimals: 7 },
  },
  venues: [
    { kind: "Soroswap", address: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH", pair: [], label: "Soroswap" },
    { kind: "Aquarius", address: "CDTSE6RLRI7ZO25JSER6E4SQR4PHJJNONEGS5HDJ3Y6LAKECRZKYN5CA", pair: ["USDC", "EURC"], label: "Aquarius concentrated" },
    { kind: "Aquarius", address: "CB37QM6EHVBDDNK7MAVQESV7WPLKV6G36TR7MHAOYWPZXLPQUWSDOK4E", pair: ["USDC", "EURC"], label: "Aquarius constant product" },
    { kind: "Aquarius", address: "CBBMQBNHB2FYVZYV7VNHOJHUMTFJLR4PUMRVQYNW6RHIKZO2NQMIBUCV", pair: ["XLM", "USDC"], label: "Aquarius concentrated" },
    { kind: "Aquarius", address: "CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE", pair: ["XLM", "USDC"], label: "Aquarius constant product" },
    { kind: "Aquarius", address: "CBDDA5YNDGQA4RB5WCAZLUA6FCZA2RPCOYXIRKP6TBCQCE5SQDXQJQ2D", pair: ["XLM", "EURC"], label: "Aquarius concentrated" },
  ],
} as const;

export type MainnetSymbol = keyof typeof MAINNET.tokens;
