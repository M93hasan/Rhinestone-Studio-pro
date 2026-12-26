export interface ClearanceStone { x: number; y: number; stoneDiameter: number; holeDiameter: number }
export interface ClearanceExample { firstIndex: number; secondIndex: number; clearance: number }
export interface ClearanceCategory { requiredGap: number; violations: number; examples: ClearanceExample[] }
export interface ClearanceReport { checkedStones: number; stone: ClearanceCategory; hole: ClearanceCategory }
/** Pairwise checks only; no boundary or machine tolerance validation. All values are in mm. */
export function checkClearances(stones: ClearanceStone[], options?: {
  stoneGap?: number; holeGap?: number; maxExamples?: number;
}): ClearanceReport;
