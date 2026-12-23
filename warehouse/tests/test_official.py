import numpy as np

from ticket.official import weigh


def test_the_weights_behind_an_average_are_recovered():
    rng = np.random.default_rng(0)
    parts = [np.cumprod(1 + rng.normal(0.03, 0.02, 80)) * 100 for _ in range(4)]
    true = [0.5, 0.3, 0.15, 0.05]
    whole = sum(w * p for w, p in zip(true, parts, strict=True))
    found, gap = weigh(parts, whole)
    assert np.allclose(found, true, atol=1e-6)
    assert gap < 1e-6
