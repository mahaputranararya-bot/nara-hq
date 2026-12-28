# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| Days 0 to 5: 8, 4, 2, 1, 1/2, 1/4 | [Fraction(8, 1), Fraction(4, 1), Fraction(2, 1), Fraction(1, 1), Fraction(1, 2), Fraction(1, 4)] | [Fraction(8, 1), Fraction(4, 1), Fraction(2, 1), Fraction(1, 1), Fraction(1, 2), Fraction(1, 4)] | take away half, day by day | ✅ |
| The rule 8 · (1/2)^x gives the same | [Fraction(8, 1), Fraction(4, 1), Fraction(2, 1), Fraction(1, 1), Fraction(1, 2), Fraction(1, 4)] | [Fraction(8, 1), Fraction(4, 1), Fraction(2, 1), Fraction(1, 1), Fraction(1, 2), Fraction(1, 4)] | formula against day-by-day eating | ✅ |
| Day 8 is about 0.03 | 0.03 | 0.03125 | 8 cut in half 8 times = 1/32 (shown rounded, tolerance 0.002) | ✅ |
| After 200 days it is still more than 0 | true | True | exact fractions, no rounding | ✅ |
| y = 0 has no solution | true | True | solve 8 · (1/2)^x = 0 | ✅ |
| But the curve gets as close to 0 as you like | 0 | 0 | limit | ✅ |
| Pizza in the hook: 1/64 after 6 cuts | 1/64 | 1/64 | 1 cut in half 6 times | ✅ |
