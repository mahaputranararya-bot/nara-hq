import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
from datetime import date, timedelta
c = Check(__file__)
born = date(2010, 5, 10)
bd = [date(2010 + i, 5, 10) for i in range(1, 30)]
says = lambda d: sum(1 for b in bd if b <= d)  # second way: count the birthdays on a calendar
c.eq("The day before the 16th birthday you say 15", 15, says(date(2026, 5, 9)), "count birthdays on a calendar")
c.eq("On the birthday you say 16", 16, says(date(2026, 5, 10)), "count birthdays on a calendar")
c.eq("The day before is about 15.997", 15.997, 15 + F((date(2026, 5, 9) - bd[14]).days, (bd[15] - bd[14]).days), "days since the last birthday ÷ days in this year", tol=0.0005)
real = lambda d: (lambda n: n + F((d - ([born] + bd)[n]).days, (([born] + bd)[n+1] - ([born] + bd)[n]).days))(says(d))
days = [born + timedelta(i) for i in range(0, 365 * 20)]
c.true("Floor of the real age = number of birthdays, every day", all(math.floor(real(d)) == says(d) for d in days), "7300 days tested")
c.eq("Floor of 15.2, 15.5, 15.9 is 15", (15, 15, 15), tuple(max(n for n in range(0, 100) if n <= v) for v in (15.2, 15.5, 15.9)), "biggest whole number that is not above")
korean = lambda b, d: d.year - b.year + 1
c.eq("Old Korean way: born 31 Dec → 1, next day → 2", (1, 2), (korean(date(2009, 12, 31), date(2009, 12, 31)), korean(date(2009, 12, 31), date(2010, 1, 1))), "year now − birth year + 1")
c.done()
