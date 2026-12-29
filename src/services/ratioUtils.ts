export const DEFAULT_RATIO_PRESET: Record<string, number> = {
  ss6: 50,
  ss10: 30,
  ss16: 20,
};

export function clampRatioValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Seçili taş boyları için başlangıç veya mevcut oranlardan türetilmiş yüzde haritası üretir.
 */
export function syncRatiosForSelection(
  selectedSizeIds: string[],
  prevRatios?: Record<string, number>,
  options?: { normalizeOnRemove?: boolean },
): Record<string, number> {
  if (selectedSizeIds.length === 0) return {};

  const prev = prevRatios ?? {};
  const hasPrev = selectedSizeIds.some((id) => typeof prev[id] === 'number' && Number.isFinite(prev[id]));

  if (!hasPrev) {
    if (
      selectedSizeIds.length === 3 &&
      selectedSizeIds.includes('ss6') &&
      selectedSizeIds.includes('ss10') &&
      selectedSizeIds.includes('ss16')
    ) {
      return { ss6: 50, ss10: 30, ss16: 20 };
    }
    return distributeEvenly(selectedSizeIds);
  }

  const next: Record<string, number> = {};
  const newIds: string[] = [];
  let keptSum = 0;

  for (const id of selectedSizeIds) {
    if (typeof prev[id] === 'number' && Number.isFinite(prev[id])) {
      const clamped = clampRatioValue(prev[id]);
      next[id] = clamped;
      keptSum += clamped;
    } else {
      newIds.push(id);
    }
  }

  if (newIds.length === 0) {
    const prevCount = Object.keys(prev).length;
    if (options?.normalizeOnRemove && prevCount > selectedSizeIds.length && keptSum > 0 && keptSum !== 100) {
      return normalizeRatiosTo100(next, selectedSizeIds);
    }
    return next;
  }

  // Newly checked sizes are automatically added to the distribution panel.
  if (keptSum === 0) {
    const share = Math.max(1, Math.round(100 / selectedSizeIds.length));
    for (const id of newIds) next[id] = share;
    return normalizeRatiosTo100(next, selectedSizeIds);
  }

  if (keptSum < 100) {
    const remaining = 100 - keptSum;
    const perNew = Math.floor(remaining / newIds.length);
    let extra = remaining - perNew * newIds.length;
    for (const id of newIds) {
      next[id] = perNew + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
    }
    return next;
  }

  const suggested = Math.max(5, Math.round(100 / selectedSizeIds.length));
  for (const id of newIds) next[id] = suggested;
  return next;
}

export function distributeEvenly(ids: string[]): Record<string, number> {
  if (ids.length === 0) return {};
  const base = Math.floor(100 / ids.length);
  let rem = 100 - base * ids.length;
  const out: Record<string, number> = {};
  for (const id of ids) {
    out[id] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
  }
  return out;
}

/**
 * Seçili taş boylarının oranlarını koruyarak tam %100 toplamına tamamlar.
 */
export function normalizeRatiosTo100(
  ratios: Record<string, number>,
  selectedSizeIds: string[],
): Record<string, number> {
  if (selectedSizeIds.length === 0) return {};
  const clean = selectedSizeIds.map((id) => ({
    id,
    val: clampRatioValue(ratios[id] ?? 0),
  }));
  const total = clean.reduce((sum, item) => sum + item.val, 0);
  if (total <= 0) return distributeEvenly(selectedSizeIds);

  const exact = clean.map((item) => {
    const raw = (item.val / total) * 100;
    const floored = Math.floor(raw);
    return {
      id: item.id,
      floored,
      frac: raw - floored,
      original: item.val,
    };
  });

  let remainder = 100 - exact.reduce((sum, item) => sum + item.floored, 0);
  const byFrac = [...exact].sort((a, b) => b.frac - a.frac || b.original - a.original);
  for (let i = 0; i < byFrac.length && remainder > 0; i++) {
    if (byFrac[i].original === 0) continue;
    byFrac[i].floored += 1;
    remainder -= 1;
  }
  for (let i = 0; i < byFrac.length && remainder > 0; i++) {
    byFrac[i].floored += 1;
    remainder -= 1;
  }

  return Object.fromEntries(exact.map((item) => [item.id, item.floored]));
}

export function getRatioTotal(ratios: Record<string, number> | undefined, selectedSizeIds: string[]): number {
  if (!ratios) return 0;
  return selectedSizeIds.reduce((sum, id) => sum + clampRatioValue(ratios[id] ?? 0), 0);
}

/**
 * Seçilen taşlar için normalize edilmiş hedef yüzdelerini (%) döndürür.
 */
export function getNormalizedTargetRatios(
  ratios: Record<string, number> | undefined,
  selectedSizeIds: string[],
): Record<string, number> {
  if (selectedSizeIds.length === 0) return {};
  const raw: Record<string, number> = {};
  let sum = 0;
  for (const id of selectedSizeIds) {
    const val = typeof ratios?.[id] === 'number' && Number.isFinite(ratios[id]) ? Math.max(0, ratios[id]) : -1;
    if (val >= 0) {
      raw[id] = val;
      sum += val;
    }
  }

  if (Object.keys(raw).length !== selectedSizeIds.length) {
    const synced = syncRatiosForSelection(selectedSizeIds, ratios);
    return getNormalizedTargetRatios(synced, selectedSizeIds);
  }

  if (sum <= 0) {
    return Object.fromEntries(selectedSizeIds.map((id) => [id, 0]));
  }

  return Object.fromEntries(
    selectedSizeIds.map((id) => [id, Number(((raw[id] / sum) * 100).toFixed(1))]),
  );
}
