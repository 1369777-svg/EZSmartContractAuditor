// supabase/functions/_shared/audit/fetch-source.ts
// Получение исходного кода контракта: Etherscan V2 или Blockscout.

import { ENV } from "../env.ts";

const ETHERSCAN_V2 = "https://api.etherscan.io/v2/api";

const ETHERSCAN_CHAINS = {
  ethereum: 1,
  base: 8453,
  bsc: 56,
  polygon: 137,
} as const;

const BLOCKSCOUT_CHAINS = {
  pulsechain: "https://scan.pulsechain.com/api",
} as const;

export type SupportedChain =
  | keyof typeof ETHERSCAN_CHAINS
  | keyof typeof BLOCKSCOUT_CHAINS;

export type SourceResult = {
  code: string;
  lines: number;
  compiler: string;
  contractName: string;
};

export async function fetchSource(
  chain: SupportedChain,
  address: string,
): Promise<SourceResult> {
  if (chain in ETHERSCAN_CHAINS) {
    return fetchViaEtherscan(chain as keyof typeof ETHERSCAN_CHAINS, address);
  }
  if (chain in BLOCKSCOUT_CHAINS) {
    return fetchViaBlockscout(chain as keyof typeof BLOCKSCOUT_CHAINS, address);
  }
  throw new Error("unsupported_chain");
}

async function fetchViaEtherscan(
  chain: keyof typeof ETHERSCAN_CHAINS,
  address: string,
): Promise<SourceResult> {
  const url =
    `${ETHERSCAN_V2}?chainid=${ETHERSCAN_CHAINS[chain]}` +
    `&module=contract&action=getsourcecode` +
    `&address=${address}&apikey=${ENV.ETHERSCAN_API_KEY}`;

  const r = await fetch(url).then((x) => x.json());
  const result = r?.result?.[0];
  if (!result?.SourceCode) throw new Error("source_not_verified");

  return normalizeResult(result);
}

async function fetchViaBlockscout(
  chain: keyof typeof BLOCKSCOUT_CHAINS,
  address: string,
): Promise<SourceResult> {
  const base = BLOCKSCOUT_CHAINS[chain];
  const url = `${base}?module=contract&action=getsourcecode&address=${address}`;

  const r = await fetch(url).then((x) => x.json());

  if (r?.status !== "1" || !r?.result?.[0]?.SourceCode) {
    throw new Error("source_not_verified");
  }

  return normalizeResult(r.result[0]);
}

function normalizeResult(result: Record<string, any>): SourceResult {
  const code = String(result.SourceCode).startsWith("{{")
    ? flattenMultiFile(result.SourceCode)
    : String(result.SourceCode);

  return {
    code,
    lines: code.split("\n").length,
    compiler: result.CompilerVersion ?? "unknown",
    contractName: result.ContractName ?? "Contract",
  };
}

/**
 * Etherscan возвращает multi-file контракты в формате:
 *   {{"File1.sol": {"content": "..."}, "File2.sol": {"content": "..."}}}
 * Собираем всё в один текст с заголовками файлов.
 */
function flattenMultiFile(raw: string): string {
  // Иногда Etherscan оборачивает в двойные скобки
  let s = raw.trim();
  if (s.startsWith("{{") && s.endsWith("}}")) s = s.slice(1, -1);

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(s);
  } catch {
    // Не смогли распарсить — возвращаем как есть
    return raw;
  }

  const parts: string[] = [];
  for (const [fileName, entry] of Object.entries(parsed)) {
    const content =
      typeof entry === "string"
        ? entry
        : (entry as { content?: string })?.content ?? "";
    parts.push(`// ==== ${fileName} ====\n${content}`);
  }
  return parts.join("\n\n");
}
