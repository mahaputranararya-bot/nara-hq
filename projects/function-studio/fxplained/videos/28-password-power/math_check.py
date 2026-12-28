import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import itertools, string
c = Check(__file__); L = string.ascii_uppercase
c.eq("1 letter: 26", 26, len(L), "count A to Z")
c.eq("2 letters: 676", 676, len(list(itertools.product(L, repeat=2))), "write every 2-letter password and count")
c.eq("3 letters: 17,576", 17576, len(list(itertools.product(L, repeat=3))), "write every 3-letter password and count")
c.eq("4 letters: 456,976", 456976, sum(1 for _ in itertools.product(L, repeat=4)), "write every 4-letter password and count")
def n(k):
    v = 1
    for _ in range(k): v *= 26
    return v
G = 10**9
c.eq("8 letters: about 3.5 minutes", 3.5, n(8) / G / 60, f"{n(8):,} options ÷ 1 billion per second", tol=0.05)
c.eq("12 letters: about 3 years", 3, n(12) / G / (365.25 * 86400), "options ÷ 1 billion ÷ seconds in a year", tol=0.1)
c.eq("14 letters: about 2,000 years", 2000, n(14) / G / (365.25 * 86400), "options ÷ 1 billion ÷ seconds in a year", tol=60)
c.done()
