// @ts-check
import { ACTIONS, ALL_DEALS, INFORMATION_SET_KEYS, firstPlayerPayoff, informationSetKey, isTerminal, playerToAct } from "./kuhn_poker.js";

/**
 * @typedef {Record<string, number[]>} ActionTable one number per action for every information set
 * @typedef {{ iterations: number, regretSums: ActionTable, strategySums: ActionTable }} Trainer
 * @typedef {(key: string) => number[]} Strategy probability of each action at an information set
 */

const UNIFORM_STRATEGY = ACTIONS.map(() => 1 / ACTIONS.length);

/** @returns {ActionTable} */
const createZeroedActionTable = () => Object.fromEntries(INFORMATION_SET_KEYS.map((key) => [key, ACTIONS.map(() => 0)]));

/** @returns {Trainer} */
export const createTrainer = () => ({ iterations: 0, regretSums: createZeroedActionTable(), strategySums: createZeroedActionTable() });

/**
 * Turns non-negative weights into probabilities. All-zero weights mean nothing is known yet.
 * @param {number[]} weights
 */
function normalize(weights) {
  const positiveWeights = weights.map((weight) => Math.max(weight, 0));
  const total = positiveWeights.reduce((sum, weight) => sum + weight, 0);
  return 0 === total ? UNIFORM_STRATEGY : positiveWeights.map((weight) => weight / total);
}

/**
 * Walks the game tree for one deal, playing both seats with regret matching, and returns the first player's value.
 * @param {Trainer} trainer
 * @param {[number, number]} deal
 * @param {string} history
 * @param {[number, number]} reachProbabilities chance that each player's own choices led here
 * @returns {number}
 */
function accumulateRegrets(trainer, deal, history, reachProbabilities) {
  if (isTerminal(history)) return firstPlayerPayoff(deal, history);
  const actingPlayer = playerToAct(history);
  const opponent = 1 - actingPlayer;
  const key = informationSetKey(deal[actingPlayer], history);
  const strategy = normalize(trainer.regretSums[key]);
  const actionValues = ACTIONS.map((action, actionIndex) => {
    const reachAfterAction = /** @type {[number, number]} */ ([...reachProbabilities]);
    reachAfterAction[actingPlayer] *= strategy[actionIndex];
    return accumulateRegrets(trainer, deal, history + action, reachAfterAction);
  });
  const nodeValue = actionValues.reduce((sum, actionValue, actionIndex) => sum + strategy[actionIndex] * actionValue, 0);
  // Values are from the first player's side, so the second player's regrets flip sign.
  const valueSign = 0 === actingPlayer ? 1 : -1;
  ACTIONS.forEach((_, actionIndex) => {
    trainer.regretSums[key][actionIndex] += reachProbabilities[opponent] * valueSign * (actionValues[actionIndex] - nodeValue);
    trainer.strategySums[key][actionIndex] += reachProbabilities[actingPlayer] * strategy[actionIndex];
  });
  return nodeValue;
}

/**
 * @param {Trainer} trainer
 * @param {number} iterationCount
 */
export function runSelfPlayIterations(trainer, iterationCount) {
  if (!Number.isInteger(iterationCount) || iterationCount < 0) throw new RangeError(`iterationCount must be a non-negative integer, got ${iterationCount}`);
  for (let iteration = 0; iteration < iterationCount; iteration += 1) {
    ALL_DEALS.forEach((deal) => accumulateRegrets(trainer, deal, "", [1, 1]));
    trainer.iterations += 1;
  }
}

/**
 * The average strategy over all iterations is what converges to equilibrium, not the latest one.
 * @param {Trainer} trainer
 * @returns {Strategy}
 */
export const averageStrategy = (trainer) => (key) => normalize(trainer.strategySums[key]);
