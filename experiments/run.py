#!/usr/bin/env python3
"""Reruns the experiments in EXPERIMENTS.md. Needs only Python 3.

    cargo build --release && python3 experiments/run.py
"""
import json, math, os, random, re, shutil, statistics as st, subprocess, tempfile, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = ROOT / "target/release/smolcade"
PONG = ROOT / "games/pong"
WORKERS = min(4, os.cpu_count() or 1)


def sim(game, ticks, seed, script="none:1"):
    out = subprocess.run(
        [BIN, "sim", game, "--ticks", str(ticks), "--seed", str(seed), "--input", script, "--json"],
        capture_output=True, text=True, check=True)
    return out.stdout


def pmap(f, items):
    with ThreadPoolExecutor(WORKERS) as pool:
        return list(pool.map(f, items))


def wilson(k, n, z=1.96):
    """95% confidence interval for a proportion, in percent."""
    p, d = k / n, 1 + z * z / n
    mid, half = (p + z * z / (2 * n)) / d, z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(100 * max(0, mid - half), 1), round(100 * min(1, mid + half), 1)]


def share(k, n):
    return {"count": k, "of": n, "percent": round(100 * k / n, 1), "ci95": wilson(k, n)}


def repeatability():
    """100 different games (seed and inputs), each run in 10 separate processes."""
    rng = random.Random(1)
    games = [(seed, ",".join(f"{rng.choice(['up', 'down', 'none'])}:{rng.randint(5, 90)}" for _ in range(60)))
             for seed in range(1, 101)]
    outputs = pmap(lambda g: sim(PONG, 5000, *g), [g for g in games for _ in range(10)])
    groups = [outputs[i:i + 10] for i in range(0, 1000, 10)]
    return {"games": 100, "runs_each": 10,
            "reruns_that_differed": sum(o != g[0] for g in groups for o in g[1:]), "reruns": 900,
            "control_distinct_results_across_games": len({g[0] for g in groups})}


def speed():
    """40 timed runs, one at a time, including process start-up."""
    sim(PONG, 200_000, 1)
    rates = []
    for _ in range(40):
        start = time.perf_counter()
        sim(PONG, 200_000, 1)
        rates.append(200_000 / (time.perf_counter() - start))
    mean, half = st.mean(rates), 2.023 * st.stdev(rates) / math.sqrt(40)
    return {"runs": 40, "ticks_per_second_mean": round(mean), "ci95": [round(mean - half), round(mean + half)],
            "median": round(st.median(rates)), "slowest": round(min(rates)), "fastest": round(max(rates)),
            "times_real_time_mean": round(mean / 60)}


def rallies(tmp):
    """Same 300 seeds with and without the random spin that fixed endless rallies."""
    broken = tmp / "no-spin"
    shutil.copytree(PONG, broken)
    source, spin = (PONG / "main.lua").read_text(), " + math.random(-5, 5) / 10"
    assert source.count(spin) == 1
    (broken / "main.lua").write_text(source.replace(spin, ""))

    def play(job):
        result = json.loads(sim(job[0], 36_000, job[1]))
        scored = [t for t, name in result["events"] if name.endswith("_scored")]
        return len(scored), not any(t >= 18_000 for t in scored)

    report = {}
    for label, game in [("without_spin", broken), ("with_spin", PONG)]:
        runs = pmap(play, [(game, seed) for seed in range(1, 301)])
        points = [p for p, _ in runs]
        report[label] = {"stuck": share(sum(s for _, s in runs), 300), "median_points": st.median(points),
                         "fewest_points": min(points), "most_points": max(points)}
    return report


def typos(tmp):
    """One random typing slip in a real name: is the right name suggested?"""
    rng, letters = random.Random(1), "abcdefghijklmnopqrstuvwxyz"
    kinds = {
        "entity": (["player", "rival", "ball", "score"], "entities.{}.x = 1"),
        "field": (["x", "y", "w", "h", "vx", "vy", "color", "visible", "text"], "local v = entities.ball.{}"),
        "button": (["up", "down", "left", "right", "a", "b"], "input.down('{}')"),
        "global": (["entities", "state", "input", "screen", "hit", "emit", "print", "math", "string", "table",
                    "pairs", "ipairs"], "local v = {}"),
    }
    keywords = set("and break do else elseif end false for function goto if in local nil not or repeat return "
                   "then true until while".split())

    def slip(word):
        i, kind = rng.randrange(len(word)), rng.choice(["swap", "drop", "add", "change"])
        c = rng.choice(letters)
        if kind == "swap" and i + 1 < len(word):
            return word[:i] + word[i + 1] + word[i] + word[i + 2:]
        if kind == "drop":
            return word[:i] + word[i + 1:]
        if kind == "add":
            return word[:i] + c + word[i:]
        return word[:i] + c + word[i + 1:]

    jobs = []
    for kind, (names, template) in kinds.items():
        made = 0
        while made < 250:
            name = rng.choice(names)
            typo = slip(name)
            if not typo or typo in names or typo in keywords:
                continue
            folder = tmp / f"{kind}-{made}"
            folder.mkdir()
            shutil.copy(PONG / "game.json", folder)
            (folder / "main.lua").write_text("function update()\n  " + template.format(typo) + "\nend\n")
            jobs.append((kind, name, typo, folder))
            made += 1

    def check(job):
        kind, name, typo, folder = job
        run = subprocess.run([BIN, "check", folder], capture_output=True, text=True)
        guess = re.search(r"Did you mean `(\w+)`", run.stderr)
        return {"kind": kind, "long": len(name) >= 4, "caught": run.returncode != 0,
                "line": "main.lua:2:" in run.stderr, "listed": bool(re.search(rf"Valid names:.*\b{name}\b", run.stderr)),
                "right": bool(guess) and guess[1] == name, "wrong": bool(guess) and guess[1] != name,
                "example": f"{typo} (meant {name}) -> {guess[1] if guess else 'no guess'}"}

    rows = pmap(check, jobs)
    count = lambda key, rs: share(sum(r[key] for r in rs), len(rs))
    return {**{k: count(k, rows) for k in ["caught", "line", "listed", "right", "wrong"]},
            "right_names_4_letters_or_more": count("right", [r for r in rows if r["long"]]),
            "right_names_under_4_letters": count("right", [r for r in rows if not r["long"]]),
            "right_by_kind": {k: count("right", [r for r in rows if r["kind"] == k]) for k in kinds},
            "wrong_examples": [e for e, _ in Counter(r["example"] for r in rows if r["wrong"]).most_common(6)]}


if __name__ == "__main__":
    started = time.time()
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        results = {"speed": speed(), "repeatability": repeatability(), "rallies": rallies(tmp), "typos": typos(tmp)}
    text = json.dumps(results, indent=2)
    (ROOT / "experiments/results.json").write_text(text + "\n")
    print(text)
    print(f"finished in {time.time() - started:.0f} s")
