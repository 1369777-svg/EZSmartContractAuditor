// packages/shared/chains.ts
// Поддерживаемые сети для MVP.

export type ChainId = "ethereum" | "base" | "bsc" | "polygon" | "pulsechain";

export type ChainMeta = {
  id: ChainId;
  name: string;
  native: string;
  chainId: number;
  explorer: string;
  explorerType: "etherscan" | "blockscout";
};

export const SUPPORTED_CHAINS: Record<ChainId, ChainMeta> = {
  ethereum: {
    id: "ethereum",
    name: "Ethereum",
    native: "ETH",
    chainId: 1,
    explorer: "https://etherscan.io",
    explorerType: "etherscan",
  },
  base: {
    id: "base",
    name: "Base",
    native: "ETH",
    chainId: 8453,
    explorer: "https://basescan.org",
    explorerType: "etherscan",
  },
  bsc: {
    id: "bsc",
    name: "BNB Chain",
    native: "BNB",
    chainId: 56,
    explorer: "https://bscscan.com",
    explorerType: "etherscan",
  },
  polygon: {
    id: "polygon",
    name: "Polygon",
    native: "POL",
    chainId: 137,
    explorer: "https://polygonscan.com",
    explorerType: "etherscan",
  },
  pulsechain: {
    id: "pulsechain",
    name: "PulseChain",
    native: "PLS",
    chainId: 369,
    explorer: "https://scan.pulsechain.com",
    explorerType: "blockscout",
  },
};

export const CHAIN_LIST: ChainMeta[] = Object.values(SUPPORTED_CHAINS);
