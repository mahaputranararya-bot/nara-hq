# Math check: 6/6 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| The day before the 16th birthday you say 15 | 15 | 15 | count birthdays on a calendar | ✅ |
| On the birthday you say 16 | 16 | 16 | count birthdays on a calendar | ✅ |
| The day before is about 15.997 | 15.997 | 5839/365 | days since the last birthday ÷ days in this year (shown rounded, tolerance 0.0005) | ✅ |
| Floor of the real age = number of birthdays, every day | true | True | 7300 days tested | ✅ |
| Floor of 15.2, 15.5, 15.9 is 15 | (15, 15, 15) | (15, 15, 15) | biggest whole number that is not above | ✅ |
| Old Korean way: born 31 Dec → 1, next day → 2 | (1, 2) | (1, 2) | year now − birth year + 1 | ✅ |
