# Math check: 8/8 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| Day 10 = Rp512 | 512 | 512 | add the money to itself, day by day (no powers) | ✅ |
| Day 20 = Rp524,288 | 524288 | 524288 | add the money to itself, day by day | ✅ |
| Day 21 = Rp1,048,576 | 1048576 | 1048576 | add the money to itself, day by day | ✅ |
| Day 21 is the first day above one million | true | True | compare day 20 and day 21 | ✅ |
| Day 30 is about Rp537 million | 537 | 536.870912 | add the money to itself, day by day, then divide by a million (shown rounded, tolerance 0.5) | ✅ |
| Day 30 = 2^29 | 536870912 | 536870912 | the exact number in our Content Tracker | ✅ |
| Table 2^0 … 2^5 | [1, 2, 4, 8, 16, 32] | [1, 2, 4, 8, 16, 32] | count the doubled items | ✅ |
| Adding Rp50,000 a day for 30 days = Rp1.5 million | 1500000 | 1500000 | add it 30 times | ✅ |
