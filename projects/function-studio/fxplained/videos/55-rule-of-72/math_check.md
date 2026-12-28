# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| 72 ÷ 6, 8, 12, 24 = 12, 9, 6, 3 | (12, 9, 6, 3) | (Fraction(12, 1), Fraction(9, 1), Fraction(6, 1), Fraction(3, 1)) | fractions | ✅ |
| Real doubling times are close: 6%, 8%, 12% | (12, 9, 6) | (11.896, 9.007, 6.117) | grow the money step by step (shown rounded, tolerance 0.15) | ✅ |
| 24%: about 3 years | 3 | 3.223 | grow the money step by step (3.2 years) (shown rounded, tolerance 0.25) | ✅ |
| 1 million at 6% for 12 years: 2.01 million | 2.01 | 491258904256726154641/244140625000000000000 | add 6% twelve times (shown rounded, tolerance 0.005) | ✅ |
| log 2 ÷ log 1.06 ≈ 11.9 | 11.9 | 11.896 | grow the money step by step (shown rounded, tolerance 0.05) | ✅ |
| 72 can be divided by 2, 3, 4, 6, 8, 9, 12 | [2, 3, 4, 6, 8, 9, 12] | [2, 3, 4, 6, 8, 9, 12] | test all numbers from 2 to 12 | ✅ |
| The two curves are close (4% to 20%) | true | True | 17 rates compared, difference below half a year | ✅ |
