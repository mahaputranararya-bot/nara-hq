import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def share(n, total=600000):  # hand out the bill in 100-rupiah coins, one person after the other
    pay = [0] * n
    for i in range(total // 100): pay[i % n] += 100
    return sum(pay) / n
c.eq("1, 2, 3, 4 people pay 600, 300, 200, 150 thousand", (600000, 300000, 200000, 150000), tuple(share(n) for n in (1, 2, 3, 4)), "share the bill coin by coin")
c.eq("Savings: 300, 100, 50 thousand", (300000, 100000, 50000), tuple(share(n) - share(n + 1) for n in (1, 2, 3)), "subtract neighbours")
c.eq("9 people pay about 67,000", 67000, share(9), "share coin by coin", tol=400)
c.eq("10 people pay 60,000", 60000, share(10), "share coin by coin")
c.eq("The 10th friend saves about 7,000", 7000, share(9) - share(10), "subtract", tol=400)
c.true("Every new friend saves less than the one before", all(F(600, n) - F(600, n+1) > F(600, n+1) - F(600, n+2) for n in range(1, 200)), "tested 199 friends")
c.true("You never pay 0", all(F(600, n) > 0 for n in range(1, 100000, 97)), "tested up to 100,000 people")
c.done()
