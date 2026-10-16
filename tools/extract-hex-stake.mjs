// tools/extract-hex-stake.mjs
// Downloads HEX source from PulseChain Blockscout v2
// and extracts the staking-related section into test-hex-stake.sol.

import { writeFile } from "node:fs/promises";

const CONTRACT = {
  address: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
  explorerApiV2: "https://api.scan.pulsechain.com/api/v2/smart-contracts",
};

// Markers that bound the staking section (function names, case-insensitive)
const STAKE_FUNCTIONS = [
  "stakeStart",
  "stakeEnd",
  "stakeGoodAccounting",
  "stakeCount",
  "stakeLists",
  "_calcPayoutRewards",
  "_stakeStartBonusHearts",
];

async function fetchHex() {
  console.log("[1/3] Fetching HEX source from Blockscout v2...");
  const url = `${CONTRACT.explorerApiV2}/${CONTRACT.address}`;
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 ez-audit-bot" },
  });
  if (!res.ok) throw new Error(`blockscout_${res.status}`);
  const data = await res.json();
  if (!data?.source_code) throw new Error("source_not_verified");
  console.log(
    `  got ${data.source_code.split("\n").length} lines, name=${data.name}, compiler=${data.compiler_version}`,
  );
  return String(data.source_code);
}

// Extract a single function block by locating "function NAME"
// and matching braces until balanced.
function extractFunction(source, funcName) {
  const re = new RegExp(
    `function\\s+${funcName}\\s*\\(`,
    "i",
  );
  const match = re.exec(source);
  if (!match) return null;

  const start = match.index;
  // Find first '{' after signature
  let i = source.indexOf("{", start);
  if (i === -1) return null;

  // Walk braces, skipping string literals and comments naively
  let depth = 0;
  let inString = null;
  let inLineComment = false;
  let inBlockComment = false;
  let j = i;
  for (; j < source.length; j++) {
    const ch = source[j];
    const next = source[j + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        j++;
      }
      continue;
    }
    if (inString) {
      if (ch === "\\") {
        j++;
        continue;
      }
      if (ch === inString) inString = null;
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      j++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      j++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      continue;
    }

    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(start, j + 1);
      }
    }
  }
  return null;
}

function main2(source) {
  console.log("[2/3] Extracting staking functions...");
  const parts = [];
  const seen = new Set();

  for (const name of STAKE_FUNCTIONS) {
    const block = extractFunction(source, name);
    if (block) {
      if (!seen.has(name)) {
        parts.push(`// ===== ${name} =====\n${block}`);
        seen.add(name);
        console.log(`  ✓ ${name}: ${block.split("\n").length} lines`);
      }
    } else {
      console.log(`  ✗ ${name}: not found`);
    }
  }

  const header = `// Extracted staking section from HEX (PulseChain)
// Address: ${CONTRACT.address}
// Extracted functions: ${[...seen].join(", ")}
// NOTE: This is a partial source, not a full compilable contract.

pragma solidity 0.5.13;

contract HEXStakeSection {
`;

  const footer = "\n}\n";
  const combined = header + "\n" + parts.join("\n\n") + footer;

  return combined;
}

async function main() {
  const src = await fetchHex();
  const extracted = main2(src);
  const lines = extracted.split("\n").length;
  console.log(`[3/3] Writing test-hex-stake.sol (${lines} lines)...`);
  await writeFile("test-hex-stake.sol", extracted, "utf8");
  console.log(`  ✓ saved: test-hex-stake.sol`);
  console.log(
    `  Preview:\n${extracted.split("\n").slice(0, 15).join("\n")}`,
  );
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});