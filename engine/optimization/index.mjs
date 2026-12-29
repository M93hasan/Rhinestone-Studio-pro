/** Async worker entry point. See ../OPTIMIZER_API.md. */
export async function optimizePlacement(input, options = {}) {
  const { solve } = await import('./solver.mjs')
  return solve(input, options)
}
