import type { TestSummaryConfig } from "@/types/test";
import { TEST_DEFAULTS } from "@/utils/config";
import { readJSON, writeJSON } from "@/utils/storage";

/** Demo-mode test rules (mirrors backend TestRules). Persisted in this browser only. */
const KEY = "ss_demo_rules";

export const demoRules: TestSummaryConfig = { ...TEST_DEFAULTS, ...readJSON<Partial<TestSummaryConfig>>(KEY, {}) };

export function setDemoRules(r: TestSummaryConfig): TestSummaryConfig {
  Object.assign(demoRules, r);
  writeJSON(KEY, demoRules);
  return { ...demoRules };
}
