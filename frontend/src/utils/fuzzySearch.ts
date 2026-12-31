import type { Product } from '../types';

/**
 * Hitung jarak Damerau-Levenshtein (mendukung substitusi, sisip, hapus,
 * dan transposisi dua huruf bersebelahan seperti "semn" -> "semen").
 */
function damerauLevenshtein(a: string, b: string): number {
  const alen = a.length;
  const blen = b.length;
  if (alen === 0) return blen;
  if (blen === 0) return alen;

  const dp: number[][] = Array.from({ length: alen + 1 }, () =>
    new Array<number>(blen + 1).fill(0)
  );

  for (let i = 0; i <= alen; i += 1) dp[i][0] = i;
  for (let j = 0; j <= blen; j += 1) dp[0][j] = j;

  for (let i = 1; i <= alen; i += 1) {
    for (let j = 1; j <= blen; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }

  return dp[alen][blen];
}

function maxTypoAllowed(tokenLen: number): number {
  if (tokenLen < 3) return 0;
  if (tokenLen <= 5) return 1;
  return 2;
}

function normalizeText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokenFuzzyScore(token: string, candidateWords: string[]): number | null {
  const maxDist = maxTypoAllowed(token.length);
  if (maxDist === 0) return null;

  let bestDist = Infinity;
  for (const word of candidateWords) {
    if (!word) continue;
    // Bandingkan terhadap kata penuh
    const fullDist = damerauLevenshtein(token, word);
    if (fullDist <= maxDist && fullDist < bestDist) {
      bestDist = fullDist;
    }
    // Bandingkan terhadap awalan kata bila kata target lebih panjang (misal "catylak" vs "catylac")
    if (word.length > token.length) {
      const prefix = word.slice(0, token.length);
      const prefDist = damerauLevenshtein(token, prefix);
      if (prefDist <= maxDist && prefDist < bestDist) {
        bestDist = prefDist;
      }
    }
  }

  return bestDist <= maxDist ? bestDist : null;
}

export interface SmartSearchResult {
  items: Product[];
  isFuzzyFallback: boolean;
}

/**
 * Pencarian barang pintar dengan prioritas bertingkat:
 * 1. Exact / awalan nama atau awal kata
 * 2. Substring `includes` pada nama / merek
 * 3. Toleransi typo (Damerau-Levenshtein) bila ada token mirip
 */
export function searchProductsSmart(
  products: Product[],
  rawQuery: string
): SmartSearchResult {
  const qNorm = normalizeText(rawQuery);
  if (!qNorm) {
    return { items: products, isFuzzyFallback: false };
  }

  const tokens = qNorm.split(' ').filter(Boolean);
  const directMatches: Array<{ product: Product; score: number }> = [];
  const fuzzyMatches: Array<{ product: Product; score: number }> = [];

  for (const p of products) {
    const namaNorm = normalizeText(p.nama);
    const merekNorm = normalizeText(p.merek || '');
    const combined = `${namaNorm} ${merekNorm}`.trim();
    const words = combined.split(' ').filter(Boolean);
    const namaWords = namaNorm.split(' ').filter(Boolean);

    // Tier 1: Exact / Prefix
    if (namaNorm === qNorm) {
      directMatches.push({ product: p, score: 0 });
      continue;
    }
    if (namaNorm.startsWith(qNorm)) {
      directMatches.push({ product: p, score: 1 });
      continue;
    }
    if (namaWords.some((w) => w.startsWith(qNorm))) {
      directMatches.push({ product: p, score: 2 });
      continue;
    }

    // Tier 2: Substring / Semua token ditemukan langsung
    if (combined.includes(qNorm)) {
      directMatches.push({ product: p, score: 3 });
      continue;
    }
    if (tokens.every((t) => combined.includes(t))) {
      directMatches.push({ product: p, score: 4 });
      continue;
    }

    // Tier 3: Fuzzy / Typo (Damerau-Levenshtein)
    let totalFuzzyDist = 0;
    let allTokensMatched = true;
    for (const token of tokens) {
      if (combined.includes(token)) {
        continue;
      }
      const dist = tokenFuzzyScore(token, words);
      if (dist === null) {
        allTokensMatched = false;
        break;
      }
      totalFuzzyDist += dist;
    }

    if (allTokensMatched) {
      fuzzyMatches.push({ product: p, score: 10 + totalFuzzyDist });
    }
  }

  directMatches.sort(
    (a, b) => a.score - b.score || a.product.nama.localeCompare(b.product.nama, 'id')
  );
  fuzzyMatches.sort(
    (a, b) => a.score - b.score || a.product.nama.localeCompare(b.product.nama, 'id')
  );

  if (directMatches.length > 0) {
    return {
      items: directMatches.map((m) => m.product),
      isFuzzyFallback: false,
    };
  }

  if (fuzzyMatches.length > 0) {
    return {
      items: fuzzyMatches.map((m) => m.product),
      isFuzzyFallback: true,
    };
  }

  return { items: [], isFuzzyFallback: false };
}
