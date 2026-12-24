import type { InventoryMovement, InventoryMovementSource } from '../types/farm';

export interface StockSyncLink {
  itemId: string;
  qty: number;
  sourceModule: InventoryMovementSource;
  sourceLabel: string;
  date: string;
  notes?: string;
}

export interface NetStockLinkInfo {
  itemId: string;
  deductedQty: number;
}

export function roundQty(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Computes the net deducted quantity per inventory item for a given source record ID
 * by summing all signed movement deltas linked to that source record.
 */
export function getLinkedStockMap(
  movements: InventoryMovement[],
  sourceId: string
): Map<string, number> {
  const netDeltaByItem = new Map<string, number>();
  for (const m of movements) {
    if (m.sourceId !== sourceId) continue;
    const prev = netDeltaByItem.get(m.inventoryItemId) ?? 0;
    netDeltaByItem.set(m.inventoryItemId, roundQty(prev + m.deltaQty));
  }
  const deducted = new Map<string, number>();
  for (const [itemId, netDelta] of netDeltaByItem.entries()) {
    if (netDelta < -0.0005) {
      deducted.set(itemId, roundQty(-netDelta));
    }
  }
  return deducted;
}

export function getPrimaryLinkedStock(
  movements: InventoryMovement[],
  sourceId: string
): NetStockLinkInfo | null {
  const map = getLinkedStockMap(movements, sourceId);
  const first = map.entries().next();
  if (first.done) return null;
  return { itemId: first.value[0], deductedQty: first.value[1] };
}

export function formatSignedQty(delta: number, unit: string): string {
  const rounded = roundQty(delta);
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toLocaleString()} ${unit}`;
}
