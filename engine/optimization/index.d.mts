import type { PlacementOptions, PlacedStone } from '../placement.mjs'
export type OptimizerInput = Omit<PlacementOptions, 'refine' | 'existingStones'> & { targetCount?: number; density?: number; spreadLarge?: boolean; dispersion?: number }
export interface Progress {
  progressPercent: number
  currentVariant: number
  totalVariants: number
  initialStoneCount: number
  /** Present on improved layouts when the input sizes include preview metadata.
   * id is the engine size key. The bridge assigns unique preview IDs. */
  bestStones?: Array<PlacedStone & { sizeId: string; ssCode: string; colorHex: string }>
  bestStoneCount: number
  bestCoveragePercent: number
  elapsedMs: number
}
export interface OptimizerOptions {
  optimizationLevel?: 'quick' | 'balanced' | 'dense' | 'maximum' | 'ultra'
  ratioMode?: 'strict' | 'balanced' | 'density' | 'free-fill'
  timeBudgetMs?: number
  maxVariants?: number
  onProgress?: (event: Progress) => void
  shouldCancel?: () => boolean
}
export interface OptimizerResult {
  stones: PlacedStone[]
  valid: boolean
  warnings: string[]
  metrics: {
    totalStones: number
    initialStoneCount: number
    addedStones: number
    stoneCoveragePercent: number
    emptySpacePercent: number
    holeCoveragePercent: number
    minimumStoneGap: number | null
    minimumHoleGap: number | null
    collisionCount: number
    boundaryViolationCount: number
    targetRatios: Record<string, number>
    actualRatios: Record<string, number>
    elapsedMs: number
    completedVariants: number
  }
}
export function optimizePlacement(input: OptimizerInput, options?: OptimizerOptions): Promise<OptimizerResult>
