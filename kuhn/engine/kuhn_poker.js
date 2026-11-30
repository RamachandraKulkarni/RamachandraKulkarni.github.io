// @ts-check

export const CARD_NAMES = ["J", "Q", "K"];
export const PASS = "p";
export const BET = "b";
// Index 0 is always pass (check or fold) and index 1 is always bet (bet or call).
export const ACTIONS = [PASS, BET];
export const FIRST_PLAYER = 0;
export const SECOND_PLAYER = 1;

/** @type {[number, number][]} */
export const ALL_DEALS = [0, 1, 2].flatMap((firstCard) =>
  [0, 1, 2].filter((secondCard) => firstCard !== secondCard).map((secondCard) => /** @type {[number, number]} */ ([firstCard, secondCard])),
);

const SHOWDOWN_AFTER_CHECKS = "pp";
const SHOWDOWN_AFTER_CALL_HISTORIES = ["bb", "pbb"];
const FIRST_PLAYER_FOLDED = "pbp";
const SECOND_PLAYER_FOLDED = "bp";
const TERMINAL_HISTORIES = [SHOWDOWN_AFTER_CHECKS, ...SHOWDOWN_AFTER_CALL_HISTORIES, FIRST_PLAYER_FOLDED, SECOND_PLAYER_FOLDED];

/** @param {string} history */
export const isTerminal = (history) => TERMINAL_HISTORIES.includes(history);

/** @param {string} history */
export const playerToAct = (history) => history.length % 2;

/** @param {string} history */
export const isFacingBet = (history) => history.endsWith(BET);

/**
 * @param {number} card
 * @param {string} history
 */
export const informationSetKey = (card, history) => `${CARD_NAMES[card]}${history}`;

/**
 * Chips won by the first player at a terminal history. Each player antes 1 and a bet adds 1.
 * @param {[number, number]} deal
 * @param {string} history
 */
export function firstPlayerPayoff(deal, history) {
  if (!isTerminal(history)) throw new Error(`Payoff requested for non-terminal history "${history}"`);
  if (SECOND_PLAYER_FOLDED === history) return 1;
  if (FIRST_PLAYER_FOLDED === history) return -1;
  const stake = SHOWDOWN_AFTER_CHECKS === history ? 1 : 2;
  return deal[FIRST_PLAYER] > deal[SECOND_PLAYER] ? stake : -stake;
}

export const INFORMATION_SET_KEYS = [0, 1, 2].flatMap((card) => ["", "pb", "p", "b"].map((history) => informationSetKey(card, history)));
