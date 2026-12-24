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


PLACES = {
    "GBA": "Greater Buenos Aires, all",
    "foods": "Of those, food",
    "other_goods": "Of those, cleaning, care and alcohol",
    "other_regions": "The other five regions",
}
RIVALS = {"everything_rises_alike": "everything rises alike", "it_repeats": "it repeats"}


def write(r: dict, names: dict[str, str], judged: tuple[int, int]) -> str:
    g, w = r["goods"], r["index"]
    whole = g["whole_period"]
    second, first, naive = w["series"]["second"], w["series"]["regular"], w["rivals"]["repeat_last_month"]
    price, single = g["price"], g["price"]["one_month"]
    change = g["change"]
    out = [
        "# Is it right?",
        "",
        (
            "Written by `ticket evaluate`. The rules were fixed first, in "
            "[EVALUATION-PROTOCOL.md](EVALUATION-PROTOCOL.md). The mistakes found later are there too, with the "
            "results before and after."
        ),
        "",
        "## In short",
        "",
        (
            f"- **Half of the time, our price of one good in one month is within {single['median_gap']:.1f}% of the "
            f"official one.** INDEC publishes the average price of {price['of']} packaged goods in "
            f"Greater Buenos Aires. Over {single['of']} pairs of good and month, "
            f"{single['within_10_percent']:.0f}% are within 10%."
        ),
        f"- **How much a food rose in three months:** {_against(change['foods']['3'])}",
        f"- **The same for cleaning, care and alcohol:** {_against(change['other_goods']['3'])}",
        f"- **In a single month,** all goods together: {_against(change['GBA']['1'])}",
        (
            f"- **As a national index it {_loses(second, naive)} the simplest rival.** It misses the monthly change "
            f"of packaged food by {second['mean_miss']:.2f} points, and repeating last month's official figure "
            f"misses by {naive['mean_miss']:.2f}. The first version missed by {first['mean_miss']:.2f}."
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
            f"{r['official_until']}."
        ),
        "",
        "### How far the price is",
        "",
        "| Gap with the official price | Median | Within 10% |",
        "|---|---:|---:|",
        (
            f"| One good in one month, {single['of']} pairs | {single['median_gap']:.1f}% | "
            f"{single['within_10_percent']:.0f}% of the pairs |"
        ),
        (
            f"| The last month, {r['official_until']} | {price['last_month']['median_gap']:.1f}% | "
            f"{price['last_month']['within_10_percent']} of {price['of']} goods |"
        ),
        (
            f"| The usual gap of each good, over all its months | {price['median_gap']:.1f}% | "
            f"{price['within_10_percent']} of {price['of']} goods |"
        ),
        "",
        (
            "The third row is the measure the protocol named. It is the kindest of the three, because gaps of "
            "opposite sign in different months cancel out, so it is not the headline."
        ),
        "",
        "### How far the change is, in points",
        "",
        "| Goods | Change over | Shelf prices | Everything rises alike | It repeats | Rows | Goods | Months |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
    ]
    for place, title in PLACES.items():
        for span, words in SPANS.items():
            j = change[place][span]
            by = j["by"]
            out.append(
                f"| {title} | {words} | {_miss(by['ours'])} | {_miss(by['everything_rises_alike'])} | "
                f"{_miss(by['it_repeats'])} | {j['rows']} | {j['goods']} | {j['months']} |"
            )
    out += [
        "",
        (
            "In brackets, 95% intervals from drawing goods again and, at the same time, months in runs as long as "
            "the change: two changes that share months are nearly the same evidence twice. The twelve-month row "
            f"has only {change['GBA']['12']['months']} end months, one after the other, so it is the weakest of the "
            "three even where its interval is narrow."
        ),
        "",
        (
            "Splitting food from the rest was decided after a reviewer asked where the advantage came from. "
            "“Everything rises alike” means the official index of packaged food, which is a natural rival for "
            "food and a less natural one for soap."
        ),
        "",
        "Apart from the rise all goods share, the correlation with INDEC in Greater Buenos Aires is "
        + ", ".join(
            f"{change['GBA'][s]['by']['ours']['correlation_apart_from_the_common_rise']:.2f} over {t}"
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
        "| Good | Our price against the official one, usual month | Rise, ours | Rise, official |",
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
            f"number would move with other shops, not how far INDEC is: the official figure falls inside it in "
            f"{second['official_inside_95']} of {len(w['months'])} months."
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


def _against(j: dict) -> str:
    """Ours next to both rivals, with a verdict that comes from the interval of the difference."""
    ours = j["by"]["ours"]["mean_miss"]
    parts = []
    for name, words in RIVALS.items():
        low, high = j["by"][name]["worse_than_ours_95"]
        verdict = "worse" if low > 0 else "better" if high < 0 else "no clear difference"
        parts.append(f"assuming that {words} misses by {j['by'][name]['mean_miss']:.2f} ({verdict})")
    return f"shelf prices miss by {ours:.2f} points; {parts[0]}, and that {parts[1].removeprefix('assuming that ')}."


def _loses(ours: dict, rival: dict) -> str:
    return "loses to" if ours["mean_miss"] > rival["mean_miss"] else "beats"


def _ends(pair: list[float]) -> str:
    return f"{pair[0]:.1f} to {pair[1]:.1f}"


def _row(title: str, j: dict) -> str:
    return (
        f"| {title} | {_miss(j)} | {j['bias']:+.2f} | {j['largest']:.2f} | {j['correlation']:.2f} | "
        f"{j['correlation_without_the_gap']:.2f} | {j['accumulated']:.1f}% |"
    )
