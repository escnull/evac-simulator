# How people behave

What each setting under **People and alarm** does, and where its numbers come from. The numbers live in [`src/js/config/occupants.js`](../src/js/config/occupants.js) and the rules in [`src/js/sim/behaviour.js`](../src/js/sim/behaviour.js).

Each number is either **published** (with a source) or an **assumption** we chose. Assumptions are the first things to replace when better data turns up.

## Reduced mobility

| Group | Share of the group | Speed: slowest / middle half / fastest (m/s) | Source |
|---|---|---|---|
| Impaired, no aid | 42% | 0.24 / 0.70–1.02 / 1.68 | [1] |
| Walking stick | 26% | 0.26 / 0.49–1.08 / 1.60 | [1] |
| Walking frame | 8% | 0.10 / 0.34–0.83 / 1.02 | [1] |
| Crutches | 5% | 0.63 / 0.67–1.24 / 1.35 | [1] |
| Manual wheelchair | 10% | average 0.69 | [2]; ±30% spread is an assumption |
| Electric wheelchair | 2% | average 0.89 | [2]; ±30% spread is an assumption |
| Needs assistance | 7% | can't leave alone | assumption |

- The four walking groups keep the proportions of the people measured in [1]. The wheelchair and assistance shares are assumptions.
- The default of 10% is close to the 10.6% of Canadians aged 15 and over with a mobility disability in 2022 [3].
- These speeds are used as measured. Panic level doesn't change them, and people with an impairment don't speed up in danger (assumption).
- **Exits with steps** (`"steps": true` in the layout file) can't be used by wheelchair users on their own. They go to a step-free exit. If none is left, they need help.
- **Help:** the nearest able person who is already leaving and within 25 m (assumption) goes back. Getting someone into an evacuation chair takes 29 s, and it then moves at up to 1.54 m/s [4]. One helper per person, and helpers don't enter the hazard zone (assumptions).

## Missing or doubting the alarm

- **Don't hear it:** 5% by default. For scale, 3.9% of Canadians aged 25–64 and 13.6% of those 65 and over have a hearing disability [5].
- **Assume it's false:** 10% by default (assumption). Real figures can be far higher: in studies of mid-rise apartment buildings, fewer than 25% of occupants read the alarm as a possible real emergency [6].
- Both groups stay until they see the hazard, or see others leaving within 8 m and in line of sight: two people if they didn't hear the alarm, three if they doubt it (assumptions). They set off 2–6 s later (assumption).
- Anyone never convinced stays. The run then ends and counts them as **still inside**.

## Closed exits

- Nobody knows in advance. Closed exits are picked at random from the exits in use (fixed by the seed), and at least one stays open.
- 38% of people read the sign from 5 m away indoors, or 10 m outdoors. The 38% is the share who saw a standard exit sign in trials [7]; the distances are assumptions.
- Everyone else finds out at the door, or after queuing beside it for 2 s (assumptions).
- People turning back tell those within 1.5 m who are still heading there (assumption). Without this, the two groups block each other in doorways for minutes.
- Exits that aren't in use at all are shut doors.

## Response time

The time from the alarm to starting to leave. **Realistic** draws from distributions fitted to observed evacuations, mostly unannounced drills [8]:

| Building type | Average | Gamma shape, scale (s) |
|---|---|---|
| Office | 134 s | 1.291, 103.901 |
| School (one delay per classroom) | 23 s | 0.757, 30.111 |
| Hospital (outpatients) | 47 s | 5.595, 8.460 |
| Shop | 44 s | 3.005, 14.564 |
| Theatre (used for assembly) | 55 s | 5.544, 9.949 |
| Hotel | 82 s | 2.787, 29.503 |

- Delays over 600 s are redrawn (assumption).
- The school data fits its curve poorly, and the hospital and theatre fits rest on small samples (33 and 15 data points).
- People inside the hazard zone leave at once, so the average in a run is usually below the table.
- Panic level doesn't affect these delays. It still affects **Quick**, which is 0 to 2.5 s after the evacuation order.
- The observed delays already include some hesitation, so adding many sceptical people on top may overstate the total.

## Alarm sound

The temporal-three evacuation signal: three half-second tones, then a pause, every 4 s. It's a quiet 520 Hz tone generated in the browser. It doesn't affect the simulation.

## Not modelled

- Wheelchairs take up the same floor space as anyone else.
- Alarm loudness doesn't vary by room.
- There are no fire wardens, and no refuge areas.

## Sources

1. Boyce, Shields and Silcock (1999), as reprinted in BRANZ Study Report [SR318 (2014)](https://d39d3mj7qio96p.cloudfront.net/media/documents/SR318_Accessible_emergency_egress.pdf), Table 3.
2. Boyce et al. (1999), as tabulated in [Lee (2018)](http://eprints.usm.my/52910/), Table 2.1.
3. Statistics Canada, [Mobility disabilities, 2022](https://www150.statcan.gc.ca/n1/pub/11-627-m/11-627-m2024056-eng.htm).
4. University of Greenwich, [HEPTAD hospital evacuation planning tool](https://fseg.gre.ac.uk/fire/HEPTAD.pdf).
5. Statistics Canada, Canadian Survey on Disability 2022, [Table 1.4.A](https://www150.statcan.gc.ca/n1/pub/89-654-x/2024001/tbl/tbl01_4a-eng.htm).
6. SFPE, [Response to Fire Alarms (2007)](https://www.sfpe.org/publications/fpemagazine/fpearchives/2007q1/2007q11).
7. Galea, Xie and Lawrence (2014), [Experimental and Survey Studies on the Effectiveness of Dynamic Signage Systems](https://core.ac.uk/download/42391772.pdf).
8. Lovreglio, Kuligowski, Gwynne and Boyce (2019), [A pre-evacuation database for use in egress simulations](https://core.ac.uk/download/287023687.pdf).
