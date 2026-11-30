// @ts-check
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { averageStrategy, runSelfPlayIterations } from "./engine/cfr_trainer.js";
import { exploitability } from "./engine/exploitability.js";

const CHECKPOINT_PATH = fileURLToPath(new URL("./checkpoint.json", import.meta.url));
// Kuhn poker solves in under a second, so the nightly budget is small on purpose to leave a curve to watch.
const NIGHTLY_ITERATIONS = 200;
const ITERATIONS_BETWEEN_MEASUREMENTS = 25;
const MEASUREMENT_HISTORY_LIMIT = 400;

const checkpoint = JSON.parse(readFileSync(CHECKPOINT_PATH, "utf8"));
for (let trained = 0; trained < NIGHTLY_ITERATIONS; trained += ITERATIONS_BETWEEN_MEASUREMENTS) {
  runSelfPlayIterations(checkpoint, ITERATIONS_BETWEEN_MEASUREMENTS);
  checkpoint.exploitabilityHistory.push({ iterations: checkpoint.iterations, exploitability: exploitability(averageStrategy(checkpoint)) });
}
checkpoint.exploitabilityHistory = checkpoint.exploitabilityHistory.slice(-MEASUREMENT_HISTORY_LIMIT);
checkpoint.updatedOn = new Date().toISOString().slice(0, 10);
writeFileSync(CHECKPOINT_PATH, `${JSON.stringify(checkpoint)}\n`);
console.log(`generation ${checkpoint.iterations}, exploitability ${checkpoint.exploitabilityHistory.at(-1).exploitability.toFixed(5)}`);
