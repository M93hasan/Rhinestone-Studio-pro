import type { PlacementOptions, PlacedStone } from '../placement.mjs'
export type OptimizerInput = Omit<PlacementOptions, 'refine' | 'existingStones'> & { density?: number }
export interface Progress {
  progressPercent: number
  currentVariant: number
  totalVariants: number
  initialStoneCount: number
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
