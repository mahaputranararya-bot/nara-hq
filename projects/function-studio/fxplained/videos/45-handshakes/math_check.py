import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
from itertools import combinations
c = Check(__file__); n = sp.symbols("n")
pairs = lambda k: sum(1 for _ in combinations(range(k), 2))  # write down every pair and count
c.eq("2, 3, 4, 5 people: 1, 3, 6, 10 handshakes", (1, 3, 6, 10), tuple(pairs(k) for k in (2, 3, 4, 5)), "count every pair")
c.eq("30 students: 435 handshakes", 435, pairs(30), "count every pair")
c.eq("30 × 29 = 870", 870, sum(29 for _ in range(30)), "add 29 thirty times")
c.eq("Adding 1 + 2 + … + 29 also gives 435", 435, sum(range(1, 30)), "new student shakes hands with everyone already there")
c.same("n(n − 1) ÷ 2 has n² inside", n*(n - 1)/2, n**2/2 - n/2, "computer algebra")
c.eq("60 people: 1,770, about 4 times as many", (1770, 4), (pairs(60), round(pairs(60) / pairs(30))), f"ratio {pairs(60)/pairs(30):.2f}")
c.done()
