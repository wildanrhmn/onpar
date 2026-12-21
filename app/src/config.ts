import { Networks } from "@stellar/stellar-sdk";

const env = import.meta.env;

export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const RPC_URL: string = env.VITE_RPC_URL || "https://soroban-testnet.stellar.org";
export const HORIZON_URL: string = env.VITE_HORIZON_URL || "https://horizon-testnet.stellar.org";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx/";
export const TENDER_CONTRACT: string =
  env.VITE_TENDER_CONTRACT || "CCGLRK4HCQFORETXOP5BJU52PYYSMPCDTXARJKN6JVAH77ZYJ4KBAQOL";

export interface Token {
  symbol: string;
  contract: string;
  decimals: number;
  // null for native XLM
  classic: { code: string; issuer: string } | null;
}

export const TOKENS: Token[] = [
  {
    symbol: "USDC",
    contract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    decimals: 7,
    classic: { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" },
  },
  {
    symbol: "EURC",
    contract: "CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ",
    decimals: 7,
    classic: { code: "EURC", issuer: "GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO" },
  },
  {
    symbol: "XLM",
    contract: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    decimals: 7,
    classic: null,
  },
];

export interface Venue {
  address: string;
  name: string;
  label: string; // what payers see
  // token contracts this venue can swap between; empty means any pair (router)
  pair: string[];
}

export const VENUES: Venue[] = [
  { address: "CCJUD55AG6W5HAI5LRVNKAE5WDP5XGZBUDS5WNTIVDU7O264UZZE7BRD", name: "Soroswap", label: "Soroswap", pair: [] },
  {
    address: "CCX7WC4S6KDBSRGVIFZN5VCZPPNIU5L5MMSHZPSAM3H6YQMRWOJCAI2P",
    name: "Aquarius USDC/EURC",
    label: "Aquarius",
    pair: [TOKENS[0].contract, TOKENS[1].contract],
  },
  {
    address: "CAYBMZYJCOMMOHOGOGBK7ANIKF3JPZAL4D7SWAPVPHC4WBMOUT5DJN5B",
    name: "Aquarius USDC/XLM",
    label: "Aquarius",
    pair: [TOKENS[0].contract, TOKENS[2].contract],
  },
];

export const tokenByContract = (contract: string) => TOKENS.find((t) => t.contract === contract);

export const venuesFor = (a: string, b: string) =>
  VENUES.filter((v) => v.pair.length === 0 || (v.pair.includes(a) && v.pair.includes(b)));
