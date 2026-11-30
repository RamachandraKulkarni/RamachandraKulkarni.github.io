// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { averageStrategy, createTrainer, runSelfPlayIterations } from "../engine/cfr_trainer.js";
import { EQUILIBRIUM_FIRST_PLAYER_VALUE, expectedFirstPlayerValue, exploitability } from "../engine/exploitability.js";
import { ALL_DEALS, INFORMATION_SET_KEYS, firstPlayerPayoff } from "../engine/kuhn_poker.js";

const BET_INDEX = 1;

function trainFor(iterationCount) {
  const trainer = createTrainer();
  runSelfPlayIterations(trainer, iterationCount);
  return averageStrategy(trainer);
}

test("the game has 6 deals and 12 information sets", () => {
  assert.equal(ALL_DEALS.length, 6);
  assert.equal(new Set(INFORMATION_SET_KEYS).size, 12);
});

test("payoffs follow the ante and bet sizes", () => {
  assert.equal(firstPlayerPayoff([2, 0], "pp"), 1);
  assert.equal(firstPlayerPayoff([0, 2], "bb"), -2);
  assert.equal(firstPlayerPayoff([0, 2], "bp"), 1);
  assert.equal(firstPlayerPayoff([2, 0], "pbp"), -1);
  assert.equal(firstPlayerPayoff([2, 1], "pbb"), 2);
  assert.throws(() => firstPlayerPayoff([2, 1], "p"));
});

test("an untrained strategy is exploitable", () => {
  assert.ok(exploitability(trainFor(0)) > 0.4);
});

test("exploitability falls as self-play continues", () => {
  const exploitabilities = [0, 10, 100, 1000, 10000].map((iterationCount) => exploitability(trainFor(iterationCount)));
  exploitabilities.slice(1).forEach((value, index) => assert.ok(value < exploitabilities[index], `${value} should be below ${exploitabilities[index]}`));
  assert.ok(exploitabilities.at(-1) < 0.005);
});

test("self-play converges to the known game value of -1/18", () => {
  const strategy = trainFor(10000);
  assert.ok(Math.abs(expectedFirstPlayerValue(strategy, strategy) - EQUILIBRIUM_FIRST_PLAYER_VALUE) < 0.005);
});

test("the trained strategy matches the published equilibrium", () => {
  const strategy = trainFor(20000);
  const betProbability = (key) => strategy(key)[BET_INDEX];
  const assertNear = (key, expected) => assert.ok(Math.abs(betProbability(key) - expected) < 0.03, `${key}: ${betProbability(key)} vs ${expected}`);
  // The second player's equilibrium is unique.
  assertNear("Jb", 0);
  assertNear("Qb", 1 / 3);
  assertNear("Kb", 1);
  assertNear("Jp", 1 / 3);
  assertNear("Qp", 0);
  assertNear("Kp", 1);
  // The first player has a family of equilibria indexed by how often the Jack bluffs.
  const jackBluffFrequency = betProbability("J");
  assert.ok(jackBluffFrequency <= 1 / 3 + 0.03);
  assertNear("K", 3 * jackBluffFrequency);
  assertNear("Qpb", jackBluffFrequency + 1 / 3);
  assertNear("Q", 0);
  assertNear("Jpb", 0);
  assertNear("Kpb", 1);
});

test("training rejects an invalid iteration count", () => {
  assert.throws(() => runSelfPlayIterations(createTrainer(), -1), RangeError);
  assert.throws(() => runSelfPlayIterations(createTrainer(), 1.5), RangeError);
});
