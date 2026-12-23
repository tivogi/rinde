"""Writes docs/EVALUATION.md from the numbers. Nothing in that page is typed by hand."""

CLASSES = {
    "01.1.1": "Bread and cereals",
    "01.1.4": "Milk, dairy and eggs",
    "01.1.5": "Oils and fats",
    "01.1.8": "Sugar and sweets",
    "01.2.1": "Coffee, tea, yerba and cocoa",
    "01.2.2": "Water, soft drinks and juice",
}
SPANS = {"1": "one month", "3": "three months", "12": "twelve months"}


def write(r: dict, names: dict[str, str], judged: tuple[int, int]) -> str:
    g, w = r["goods"], r["index"]
    three = g["change"]["GBA"]["3"]["by"]
    whole = g["whole_period"]
    second, first, naive = w["series"]["second"], w["series"]["regular"], w["rivals"]["repeat_last_month"]
    price = g["price"]
    out = [
        "# Is it right?",
        "",
        (
            "Written by `ticket evaluate`. The rules were fixed first, in "
            "[EVALUATION-PROTOCOL.md](EVALUATION-PROTOCOL.md)."
        ),
        "",
        "## In short",
        "",
        (
            f"- **The price of one product is close to the official one.** Over {price['of']} goods whose "
            f"average price INDEC publishes for Greater Buenos Aires, the median gap is "
            f"**{price['median_gap']:.1f}%**. {price['within_10_percent']} of {price['of']} are within 10%."
        ),
        (
            f"- **How much one product rose is measured better than by two rules that need no shelf data.** The "
            f"three-month change misses by {_miss(three['ours'])} points. Assuming that everything rises alike "
            f"misses by {_miss(three['everything_rises_alike'])}, and repeating the last change by "
            f"{_miss(three['it_repeats'])}."
        ),
        (
            f"- **As a national index it loses to the simplest rival.** It misses the monthly change of packaged "
            f"food by {second['mean_miss']:.2f} points, and repeating last month's official figure misses by "
            f"{naive['mean_miss']:.2f}. The first version was worse: {first['mean_miss']:.2f}."
        ),
        "",
        (
            "So the application shows products, shops and baskets. It does not offer itself as a measure of "
            "inflation."
        ),
        "",
        "## One product at a time",
        "",
        (
            f"{r['days']} days, {r['prices'] / 1e9:.1f} billion prices, from August 2024. Official prices until "
            f"{r['official_until']}. Intervals of 95%, redrawing whole goods."
        ),
        "",
        "### How far the change is, in points",
        "",
        "| Region | Change over | Shelf prices | Everything rises alike | It repeats | Rows | Goods |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for place, title in (("GBA", "Greater Buenos Aires"), ("other_regions", "The other five")):
        for span, words in SPANS.items():
            j = g["change"][place][span]
            by = j["by"]
            out.append(
                f"| {title} | {words} | {_miss(by['ours'])} | {_miss(by['everything_rises_alike'])} | "
                f"{_miss(by['it_repeats'])} | {j['rows']} | {j['goods']} |"
            )
    one = g["change"]["GBA"]["1"]["by"]
    out += [
        "",
        (
            f"Over a single month the shelf does not beat the assumption that everything rises alike "
            f"({one['ours']['mean_miss']:.2f} against {one['everything_rises_alike']['mean_miss']:.2f}): the "
            "change of one month is small next to the noise of both sides. From three months on it wins."
        ),
        "",
        "Apart from the rise all goods share, the correlation with INDEC in Greater Buenos Aires is "
        + ", ".join(
            f"{g['change']['GBA'][s]['by']['ours']['correlation_apart_from_the_common_rise']:.2f} over {t}"
            for s, t in SPANS.items()
        )
        + ".",
        "",
        "### Every good",
        "",
        (
            f"Change between {whole['since']} and {whole['until']}. The miss is "
            f"{whole['mean_miss']:.1f} points on average and the correlation is {whole['correlation']:.2f}. "
            "This table was not in the protocol: it is here to be read, not as a headline."
        ),
        "",
        "| Good | Our price against the official one | Rise, ours | Rise, official |",
        "|---|---:|---:|---:|",
    ]
    gaps = {row["good"]: row["gap"] for row in price["goods"]}
    for row in sorted(whole["goods"], key=lambda x: -x["official"]):
        out.append(
            f"| {names[row['good']]} | {gaps[row['good']]:+.0f}% | {row['ours']:.0f}% | {row['official']:.0f}% |"
        )
    out += [
        "",
        (
            "The large gaps in price are different things under one name. INDEC follows one kind of nappy and "
            "one kind of water, and the shelf has them all."
        ),
        "",
        "## The whole of packaged food",
        "",
        (
            f"Six classes, {r['packaged_share_of_food'] * 100:.0f}% of what INDEC counts as food and drink. "
            f"{len(w['months'])} changes from {w['months'][0]['month']} to {w['months'][-1]['month']}."
        ),
        "",
        "| Series | Mean miss, points | Bias | Largest | Correlation | Without the gap month | Adds up to |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    titles = {
        "regular": "First version, the headline of the protocol",
        "with_promo": "First, with shelf promotions",
        "early": "First, half of the month",
        "by_branches": "First, retailers by branches",
        "matched": "First, plain matched products",
        "with_doubtful": "First, with doubtful prices",
        "second": "**Second version**",
        "second_with_promo": "Second, with shelf promotions",
        "second_early": "Second, half of the month",
    }
    for name, title in titles.items():
        out.append(_row(title, w["series"][name]))
    out.append(_row("Rival: repeat last month", naive))
    out.append(_row("Rival: mean of the last three", w["rivals"]["mean_of_three"]))
    out += [
        "",
        f"INDEC adds up to {w['official_accumulated']:.1f}%.",
        "",
        "**How to read it.**",
        "",
        (
            "- The second version was designed after seeing the errors of the first one over these same months, "
            "so its error here is not a clean test. The clean test starts in December 2026."
        ),
        (
            "- The high correlations come from one point: July 2026 is compared with March, because the archive "
            "has no days between. The column without that month is the honest one, and it is low."
        ),
        (
            "- INDEC moves little from one month to the next, so repeating its last figure is hard to beat. "
            "Supermarkets are also only part of where people buy."
        ),
        "",
        "| Class | First: miss | Second: miss | Second adds up to | INDEC adds up to |",
        "|---|---:|---:|---:|---:|",
    ]
    for code, c in w["classes"].items():
        out.append(
            f"| {CLASSES[code]} | {c['regular']['mean_miss']:.2f} | {c['second']['mean_miss']:.2f} | "
            f"{c['second']['accumulated']:.0f}% | {c['official_accumulated']:.0f}% |"
        )
    out += [
        "",
        (
            "Oils stay the worst class. Most barcodes of oil are olive oil, "
            "and people buy sunflower oil. Without sales, no weight fixes that."
        ),
        "",
        "| Month | INDEC | First version | Second version |",
        "|---|---:|---:|---:|",
    ]
    for m in w["months"]:
        label = m["month"] + (f" since {m['since']}" if m["month"] == "2026-07" else "")
        out.append(
            f"| {label} | {m['official']:.2f}% | {m['regular']:.2f}% ({_ends(m['regular_95'])}) | "
            f"{m['second']:.2f}% ({_ends(m['second_95'])}) |"
        )
    out += [
        "",
        (
            "The interval of each month comes from redrawing retailers and products. It says how much our own "
            "number would move with other shops, not how far INDEC is."
        ),
        "",
        "## What could still be wrong",
        "",
        (
            f"- **The class of a product** is read from its name. On {judged[1]} products drawn at random after "
            f"the last change of the rules, {judged[0]} were right ({judged[0] / judged[1] * 100:.0f}%)."
        ),
        (
            f"- **The weights of INDEC** are recovered from its own series. The rebuilt food index is never more "
            f"than {r['official_misfit_percent']:.2f}% away from the published one."
        ),
        "- **One day a week** was recovered before December 2026. January 2025 has two days.",
        "- **Only what large retailers declare.** Neither INDEC nor we know if the till charges it.",
        "- **Fresh food is out.** Meat, fruit, vegetables and cheese by weight have no common code.",
        "",
    ]
    return "\n".join(out)


def _miss(j: dict) -> str:
    low, high = j["mean_miss_95"]
    return f"{j['mean_miss']:.2f} ({low:.2f}–{high:.2f})"


def _ends(pair: list[float]) -> str:
    return f"{pair[0]:.1f} to {pair[1]:.1f}"


def _row(title: str, j: dict) -> str:
    return (
        f"| {title} | {_miss(j)} | {j['bias']:+.2f} | {j['largest']:.2f} | {j['correlation']:.2f} | "
        f"{j['correlation_without_the_gap']:.2f} | {j['accumulated']:.1f}% |"
    )
