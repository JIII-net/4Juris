// Money is integer centavos everywhere (CEO plan G2). No floats near the ledger.
export type Centavos = bigint & { readonly __brand: "Centavos" };

export function centavos(n: bigint | number | string): Centavos {
  const v = typeof n === "bigint" ? n : BigInt(Math.round(Number(n)));
  return v as Centavos;
}

export function pesosToCentavos(pesos: string): Centavos {
  const clean = pesos.replace(/[₱,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) throw new Error(`Invalid peso amount: ${pesos}`);
  const [whole, frac = ""] = clean.split(".");
  const sign = whole.startsWith("-") ? -1n : 1n;
  const w = BigInt(whole.replace("-", "") || "0");
  const f = BigInt(frac.padEnd(2, "0"));
  return (sign * (w * 100n + f)) as Centavos;
}

export function formatPeso(c: bigint | number | null | undefined): string {
  if (c === null || c === undefined) return "₱0";
  const v = typeof c === "bigint" ? c : BigInt(c);
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const whole = (abs / 100n).toLocaleString("en-PH");
  const frac = abs % 100n;
  const tail = frac === 0n ? "" : `.${frac.toString().padStart(2, "0")}`;
  return `${neg ? "-" : ""}₱${whole}${tail}`;
}
