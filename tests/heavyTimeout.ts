/** Whole-simulation tests: v8 coverage (VITE_CI_COVERAGE=1) slows them several times over. */
export const HEAVY_TEST_TIMEOUT = import.meta.env.VITE_CI_COVERAGE === '1' ? 600_000 : 120_000
