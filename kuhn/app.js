// @ts-check
import { averageStrategy, createTrainer, runSelfPlayIterations } from "./engine/cfr_trainer.js";
import { EQUILIBRIUM_FIRST_PLAYER_VALUE, expectedFirstPlayerValue, exploitability } from "./engine/exploitability.js";
import { ACTIONS, ALL_DEALS, BET, CARD_NAMES, firstPlayerPayoff, informationSetKey, isFacingBet, isTerminal, playerToAct } from "./engine/kuhn_poker.js";

const BET_INDEX = ACTIONS.indexOf(BET);
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const BOT_THINKING_MILLISECONDS = 450;
const TRAINING_FRAMES = 40;
const CHART_WIDTH = 520;
const CHART_HEIGHT = 190;
const SMALLEST_CHARTED_EXPLOITABILITY = 1e-4;

// How often equilibrium play bets or calls in each spot. A range means a family of equilibria exists.
const EQUILIBRIUM_BET_RANGES = {
  J: [0, 1 / 3], Q: [0, 0], K: [0, 1], Jpb: [0, 0], Qpb: [1 / 3, 2 / 3], Kpb: [1, 1],
  Jp: [1 / 3, 1 / 3], Qp: [0, 0], Kp: [1, 1], Jb: [0, 0], Qb: [1 / 3, 1 / 3], Kb: [1, 1],
};
const SPOT_DESCRIPTIONS = { "": "opens: bets", pb: "after checking: calls", p: "checked to: bets", b: "bet into: calls" };
const SPOTS_BY_SEAT = [{ seat: "Acting first", histories: ["", "pb"] }, { seat: "Acting second", histories: ["p", "b"] }];

/** @param {string} id */
const element = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const lab = { trainer: createTrainer(), measurements: /** @type {{iterations: number, exploitability: number}[]} */ ([]), isTraining: false };
const match = { humanSeat: 1, deal: ALL_DEALS[0], history: "", humanChips: 0, handsPlayed: 0 };

const botStrategy = () => averageStrategy(lab.trainer);

function recordMeasurement() {
  lab.measurements.push({ iterations: lab.trainer.iterations, exploitability: exploitability(botStrategy()) });
}

/** @param {{iterations: number, regretSums: object, strategySums: object, exploitabilityHistory?: object[]}} checkpoint */
function adoptCheckpoint(checkpoint) {
  lab.trainer = structuredClone({ iterations: checkpoint.iterations, regretSums: checkpoint.regretSums, strategySums: checkpoint.strategySums });
  lab.measurements = structuredClone(checkpoint.exploitabilityHistory ?? []);
  if (0 === lab.measurements.length) recordMeasurement();
  renderLab();
}

function resetToUntrainedBot() {
  adoptCheckpoint({ ...createTrainer(), exploitabilityHistory: [] });
}

async function loadNightlyBot() {
  const response = await fetch("./checkpoint.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`checkpoint.json returned ${response.status}`);
  adoptCheckpoint(await response.json());
}

/** @param {number} iterationCount */
function trainInVisibleSteps(iterationCount) {
  if (lab.isTraining) return;
  lab.isTraining = true;
  const targetIterations = lab.trainer.iterations + iterationCount;
  const iterationsPerFrame = Math.ceil(iterationCount / TRAINING_FRAMES);
  const trainOneFrame = () => {
    runSelfPlayIterations(lab.trainer, Math.min(iterationsPerFrame, targetIterations - lab.trainer.iterations));
    recordMeasurement();
    renderLab();
    lab.isTraining = lab.trainer.iterations < targetIterations;
    if (lab.isTraining) requestAnimationFrame(trainOneFrame);
  };
  requestAnimationFrame(trainOneFrame);
}

function renderConvergenceChart() {
  const chart = element("convergence-chart");
  const chartedMeasurements = lab.measurements.filter((measurement) => 0 < measurement.iterations);
  const largestIteration = Math.max(10, ...chartedMeasurements.map((measurement) => measurement.iterations));
  const horizontal = (/** @type {number} */ iterations) => (Math.log10(iterations) / Math.log10(largestIteration)) * CHART_WIDTH;
  const decadesShown = -Math.log10(SMALLEST_CHARTED_EXPLOITABILITY);
  const vertical = (/** @type {number} */ value) => (-Math.log10(Math.max(value, SMALLEST_CHARTED_EXPLOITABILITY)) / decadesShown) * CHART_HEIGHT;
  const gridLines = [0.1, 0.01, 0.001].map((value) => `<line x1="0" x2="${CHART_WIDTH}" y1="${vertical(value)}" y2="${vertical(value)}"/><text x="4" y="${vertical(value) - 4}">${value}</text>`);
  const curve = chartedMeasurements.map((measurement) => `${horizontal(measurement.iterations).toFixed(1)},${vertical(measurement.exploitability).toFixed(1)}`).join(" ");
  chart.innerHTML = `<g class="grid">${gridLines.join("")}</g><polyline points="${curve}"/>`;
}

/** @param {string} key */
function renderStrategyRow(key) {
  const [equilibriumLow, equilibriumHigh] = EQUILIBRIUM_BET_RANGES[/** @type {keyof typeof EQUILIBRIUM_BET_RANGES} */ (key)];
  const betProbability = botStrategy()(key)[BET_INDEX];
  const history = key.slice(1);
  return `<div class="spot"><span class="spot-card">${key[0]}</span><span class="spot-name">${SPOT_DESCRIPTIONS[/** @type {keyof typeof SPOT_DESCRIPTIONS} */ (history)]}</span>
    <span class="track"><span class="equilibrium" style="left:${equilibriumLow * 100}%;width:${(equilibriumHigh - equilibriumLow) * 100}%"></span><span class="learned" style="width:${betProbability * 100}%"></span></span>
    <span class="spot-value">${(betProbability * 100).toFixed(0)}%</span></div>`;
}

function renderStrategyTable() {
  element("strategy-table").innerHTML = SPOTS_BY_SEAT.map(({ seat, histories }) =>
    `<h3>${seat}</h3>${histories.flatMap((history) => CARD_NAMES.map((_, card) => renderStrategyRow(informationSetKey(card, history)))).join("")}`).join("");
}

function renderLab() {
  const strategy = botStrategy();
  element("generation").textContent = lab.trainer.iterations.toLocaleString("en-US");
  element("exploitability").textContent = exploitability(strategy).toFixed(4);
  element("game-value").textContent = expectedFirstPlayerValue(strategy, strategy).toFixed(4);
  element("equilibrium-value").textContent = EQUILIBRIUM_FIRST_PLAYER_VALUE.toFixed(4);
  renderConvergenceChart();
  renderStrategyTable();
}

/** @param {string} history */
const actionLabels = (history) => (isFacingBet(history) ? ["Fold", "Call"] : ["Check", "Bet"]);

/** @param {string} message */
function narrate(message) {
  element("narration").textContent = message;
}

function renderTable() {
  const isHandOver = isTerminal(match.history);
  const botSeat = 1 - match.humanSeat;
  element("human-card").textContent = CARD_NAMES[match.deal[match.humanSeat]];
  element("bot-card").textContent = isHandOver ? CARD_NAMES[match.deal[botSeat]] : "";
  element("bot-card").classList.toggle("face-down", !isHandOver);
  element("seat-note").textContent = 0 === match.humanSeat ? "You act first this hand." : "The bot acts first this hand.";
  element("score").textContent = `${0 < match.humanChips ? "+" : ""}${match.humanChips} chips over ${match.handsPlayed} hands`;
  const isHumanTurn = !isHandOver && match.humanSeat === playerToAct(match.history);
  const labels = actionLabels(match.history);
  ACTIONS.forEach((_, actionIndex) => {
    const button = /** @type {HTMLButtonElement} */ (element(`action-${actionIndex}`));
    button.textContent = labels[actionIndex];
    button.disabled = !isHumanTurn;
  });
  element("next-hand").hidden = !isHandOver;
}

function settleHand() {
  const firstPlayerChips = firstPlayerPayoff(match.deal, match.history);
  const humanChipsWon = 0 === match.humanSeat ? firstPlayerChips : -firstPlayerChips;
  match.humanChips += humanChipsWon;
  match.handsPlayed += 1;
  narrate(`${element("narration").textContent} ${0 < humanChipsWon ? `You win ${humanChipsWon}.` : `The bot wins ${-humanChipsWon}.`}`);
}

/**
 * @param {string} actor
 * @param {number} actionIndex
 */
function applyAction(actor, actionIndex) {
  const verb = actionLabels(match.history)[actionIndex].toLowerCase();
  narrate(`${element("narration").textContent} ${actor} ${verb}${"You" === actor ? "" : "s"}.`.trim());
  match.history += ACTIONS[actionIndex];
  if (isTerminal(match.history)) settleHand();
  renderTable();
  if (!isTerminal(match.history) && match.humanSeat !== playerToAct(match.history)) setTimeout(playBotAction, BOT_THINKING_MILLISECONDS);
}

function playBotAction() {
  const botSeat = 1 - match.humanSeat;
  const betProbability = botStrategy()(informationSetKey(match.deal[botSeat], match.history))[BET_INDEX];
  applyAction("Bot", Math.random() < betProbability ? BET_INDEX : 1 - BET_INDEX);
}

function dealNextHand() {
  match.humanSeat = 1 - match.humanSeat;
  match.deal = ALL_DEALS[Math.floor(Math.random() * ALL_DEALS.length)];
  match.history = "";
  narrate("");
  renderTable();
  if (0 !== match.humanSeat) setTimeout(playBotAction, BOT_THINKING_MILLISECONDS);
}

function connectControls() {
  ACTIONS.forEach((_, actionIndex) => element(`action-${actionIndex}`).addEventListener("click", () => applyAction("You", actionIndex)));
  element("next-hand").addEventListener("click", dealNextHand);
  document.querySelectorAll("[data-train]").forEach((button) =>
    button.addEventListener("click", () => trainInVisibleSteps(Number(/** @type {HTMLElement} */ (button).dataset.train))));
  element("reset-bot").addEventListener("click", resetToUntrainedBot);
  element("load-nightly").addEventListener("click", () => loadNightlyBot().catch(reportMissingCheckpoint));
}

/** @param {Error} error */
function reportMissingCheckpoint(error) {
  element("lab-note").textContent = `The nightly bot could not be loaded (${error.message}), so this one starts untrained.`;
  resetToUntrainedBot();
}

connectControls();
await loadNightlyBot().catch(reportMissingCheckpoint);
dealNextHand();
