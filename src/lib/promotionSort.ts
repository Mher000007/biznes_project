export interface PinSortMeta {
  order?: number;
  isPinned?: boolean;
  pinnedPosition?: number;
}

/**
 * Deterministically orders promotional entries so admin-pinned slots remain locked
 * at their target positions even when unpinned listings change.
 */
export function sortWithPinnedSlots<T>(
  items: T[],
  getMeta: (item: T) => PinSortMeta | null | undefined,
  fallbackCompare?: (a: T, b: T) => number
): T[] {
  if (items.length <= 1) return [...items];

  const pinnedEntries: Array<{ item: T; targetSlot: number; order: number }> = [];
  const unpinnedItems: T[] = [];

  for (const item of items) {
    const meta = getMeta(item);
    if (meta?.isPinned) {
      const rawPos =
        typeof meta.pinnedPosition === "number"
          ? meta.pinnedPosition
          : typeof meta.order === "number"
            ? meta.order
            : 0;
      const clamped = Math.max(0, Math.min(items.length - 1, Math.round(rawPos)));
      pinnedEntries.push({
        item,
        targetSlot: clamped,
        order: typeof meta.order === "number" ? meta.order : clamped,
      });
    } else {
      unpinnedItems.push(item);
    }
  }

  unpinnedItems.sort((a, b) => {
    const orderA = typeof getMeta(a)?.order === "number" ? (getMeta(a)!.order as number) : 9999;
    const orderB = typeof getMeta(b)?.order === "number" ? (getMeta(b)!.order as number) : 9999;
    if (orderA !== orderB) return orderA - orderB;
    return fallbackCompare ? fallbackCompare(a, b) : 0;
  });

  if (pinnedEntries.length === 0) return unpinnedItems;

  pinnedEntries.sort((a, b) => a.targetSlot - b.targetSlot || a.order - b.order);

  const slots: Array<T | null> = new Array(items.length).fill(null);
  for (const entry of pinnedEntries) {
    let idx = entry.targetSlot;
    while (idx < slots.length && slots[idx] !== null) {
      idx++;
    }
    if (idx < slots.length) {
      slots[idx] = entry.item;
    } else {
      const freeIdx = slots.indexOf(null);
      if (freeIdx !== -1) slots[freeIdx] = entry.item;
    }
  }

  let uIdx = 0;
  for (let i = 0; i < slots.length && uIdx < unpinnedItems.length; i++) {
    if (slots[i] === null) {
      slots[i] = unpinnedItems[uIdx++];
    }
  }

  return slots.filter((entry): entry is T => entry !== null);
}
