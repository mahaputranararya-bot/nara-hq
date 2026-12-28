import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); f = lambda x: 20000 * x + 50000
def save(weeks, step=20000):  # add the money week by week
    m = 50000
    for _ in range(weeks): m += step
    return m
for w in (0, 1, 2, 3, 10): c.eq(f"Week {w}: {f(w):,}", f(w), save(w), "add 20,000 week by week")
c.eq("Slope is 20,000", 20000, F(f(10) - f(0), 10 - 0), "rise ÷ run between week 0 and week 10")
c.eq("Intercept is 50,000", 50000, f(3) - 3 * 20000, "go back 3 steps from week 3")
c.true("Saving 40,000 a week is steeper", save(5, 40000) > save(5), "250,000 against 150,000 after 5 weeks")
c.done()
