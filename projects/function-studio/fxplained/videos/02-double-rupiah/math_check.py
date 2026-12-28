import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def day(n):  # double by adding the money to itself, one day at a time
    m = 1
    for _ in range(n - 1): m = m + m
    return m
c.eq("Day 10 = Rp512", 512, day(10), "add the money to itself, day by day (no powers)")
c.eq("Day 20 = Rp524,288", 524288, day(20), "add the money to itself, day by day")
c.eq("Day 21 = Rp1,048,576", 1048576, day(21), "add the money to itself, day by day")
c.true("Day 21 is the first day above one million", day(20) < 10**6 < day(21), "compare day 20 and day 21")
c.eq("Day 30 is about Rp537 million", 537, day(30) / 1e6, "add the money to itself, day by day, then divide by a million", tol=0.5)
c.eq("Day 30 = 2^29", 2**29, 536870912, "the exact number in our Content Tracker")
c.eq("Table 2^0 … 2^5", [1, 2, 4, 8, 16, 32], [len(range(day(i + 1))) for i in range(6)], "count the doubled items")
c.eq("Adding Rp50,000 a day for 30 days = Rp1.5 million", 1500000, sum([50000] * 30), "add it 30 times")
c.done()
