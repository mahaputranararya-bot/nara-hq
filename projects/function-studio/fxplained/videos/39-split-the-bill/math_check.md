# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| 1, 2, 3, 4 people pay 600, 300, 200, 150 thousand | (600000, 300000, 200000, 150000) | (600000.0, 300000.0, 200000.0, 150000.0) | share the bill coin by coin | ✅ |
| Savings: 300, 100, 50 thousand | (300000, 100000, 50000) | (300000.0, 100000.0, 50000.0) | subtract neighbours | ✅ |
| 9 people pay about 67,000 | 67000 | 66666.66666666667 | share coin by coin (shown rounded, tolerance 400) | ✅ |
| 10 people pay 60,000 | 60000 | 60000.0 | share coin by coin | ✅ |
| The 10th friend saves about 7,000 | 7000 | 6666.6666666666715 | subtract (shown rounded, tolerance 400) | ✅ |
| Every new friend saves less than the one before | true | True | tested 199 friends | ✅ |
| You never pay 0 | true | True | tested up to 100,000 people | ✅ |
