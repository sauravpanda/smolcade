// The statistics, kept small. Each function says in plain words what it gives.
const Z = 1.96; // 95%

/** 95% range for a success rate: k successes in n attempts (Wilson). */
export function rateRange(k, n) {
  const p = k / n, d = 1 + Z ** 2 / n;
  const middle = (p + Z ** 2 / (2 * n)) / d;
  const half = (Z / d) * Math.sqrt((p * (1 - p)) / n + Z ** 2 / (4 * n ** 2));
  return [Math.max(0, middle - half), Math.min(1, middle + half)];
}

/** 95% range for the difference between two success rates (Newcombe). */
export function differenceRange(k1, n1, k2, n2) {
  const [p1, p2] = [k1 / n1, k2 / n2];
  const [[l1, u1], [l2, u2]] = [rateRange(k1, n1), rateRange(k2, n2)];
  const d = p1 - p2;
  return [d - Math.hypot(p1 - l1, u2 - p2), d + Math.hypot(u1 - p1, p2 - l2)];
}

/** Attempts needed per engine to notice a difference in 80% of benchmarks. */
export const attemptsNeeded = (p1, p2, difference = p1 - p2) =>
  Math.ceil(((Z + 0.8416) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2))) / difference ** 2);

/** Random numbers that are the same every time. */
export function generator(seed) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * 95% range by resampling: draw the attempts again at random, many times, and
 * see how much the answer moves. With `games`, whole games are redrawn too,
 * which shows how much depends on the choice of games.
 */
export function resampledRange(results, measure, { games = false, rounds = 4000 } = {}) {
  const random = generator(20261224);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const groups = Object.values(Object.groupBy(results, (r) => r.game))
    .map((rows) => Object.values(Object.groupBy(rows, (r) => r.engine)));
  const values = [];
  for (let i = 0; i < rounds; i++) {
    const drawn = [];
    for (const group of groups) {
      for (const rows of games ? pick(groups) : group) for (const _ of rows) drawn.push(pick(rows));
    }
    const value = measure(drawn);
    if (Number.isFinite(value)) values.push(value);
  }
  values.sort((a, b) => a - b);
  return [values[Math.floor(values.length * 0.025)], values[Math.ceil(values.length * 0.975) - 1]];
}

const of = (results, engine) => results.filter((r) => r.engine === engine);
const compare = (results, value) => ["smolcade", "phaser"].map((engine) => mean(of(results, engine).map(value)));

export function difference(results) {
  const [s, p] = compare(results, (r) => Number(r.success));
  return s - p;
}
export function tokenRatio(results) {
  const [s, p] = compare(results, (r) => r.tokens);
  return s / p;
}

/** Applies the rules that were fixed before any run. */
export function judge(results) {
  const [s, p] = ["smolcade", "phaser"].map((engine) => of(results, engine));
  const wins = (rows) => rows.filter((r) => r.success).length;
  const gap = difference(results);
  const gapRange = differenceRange(wins(s), s.length, wins(p), p.length);
  const ratio = tokenRatio(results);
  const ratioRange = resampledRange(results, tokenRatio);
  // The small allowance keeps rounding from turning exactly 20 points into 19.99.
  const better = gap >= 0.2 - 1e-9 && gapRange[0] > 0;
  const cheaper = gapRange[0] > -0.1 && ratio <= 0.5 && ratioRange[1] < 1;
  return { gap, gapRange, ratio, ratioRange, better, cheaper, success: better || cheaper };
}
