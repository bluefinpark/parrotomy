# Benchmark rules

**Status: no results.** The tools below work, but no reference answers have been reviewed by people yet. Until that happens, every evaluator is shown as Unverified, and there are no pass marks, weights, or approved models.

A model's name says nothing about its results here. Performance belongs to a combination of model version, tools, access to sources, language, field, conditions, date, and benchmark version.

## What is measured

Keep these measurements apart. A model can judge well and still search or split a text badly.

| Measurement | Definition | Available now |
| --- | --- | --- |
| Known ideas found | Share of units with a confirmed earlier match that the evaluator found | Yes |
| **False Novelty Rate** | Units called new, divided by all units with a confirmed earlier match | Yes |
| New ideas recognized | Share of the control units, which are new in the material, that were recognized | Yes |
| Held | Answers of UNKNOWN, for known and new units separately | Yes |
| Evidence withdrawn | YES answers whose evidence did not hold, out of all YES answers | Yes |
| Agreement by unit | Same answer to the same question for the same unit | Yes |
| Agreement on evidence | Same sources cited when both answer YES | Yes |
| Splitting into units | Whether the right units were found | No |
| Search | Whether earlier sources were found, including translations and original sources | No |
| Agreement with human reviewers | The same comparison, against reviewed answers | Needs reviewed cases |

The known and the new units belong together. A model that calls everything old has a False Novelty Rate of zero, but it recognizes no new ideas. A model that always answers UNKNOWN shows up under Held.

Always publish the number of units next to a rate.

## Compare two evaluators

Both must judge the same units, so fix the unit list first.

```sh
node bin/parrotomy.js lock bundle.json first-reply.txt -o locked.json
node bin/parrotomy.js prompt locked.json -o prompt.txt
# Run the prompt in both AIs, then:
node bin/parrotomy.js compare locked.json reply-a.txt reply-b.txt
```

Agreement is counted unit by unit. If two evaluators each call two of five units new, but only one unit is the same, they agree on 3 of 5. Equal totals do not mean agreement.

To test how stable one evaluator is, compare two runs of the same evaluator.

## Score one evaluator

```sh
mkdir replies
node bin/parrotomy.js lock examples/calendar-joke/bundle.json examples/calendar-joke/judgment.json -o locked.json
node bin/parrotomy.js prompt locked.json -o prompt.txt
# Save the AI's reply as replies/calendar-joke.txt, and repeat for the other examples. Then:
node bin/parrotomy.js score examples replies
```

Cases without a reply are counted as not run.

## Publishing results

A submitted result needs the evaluator's name and version, tools, date, conditions, rules version, and the raw replies. Submitted results and independently reproduced results are listed separately. A submitted record does not prove that the run took place.

## Before the first official results

1. Collect cases with clear usage rights, in several genres, with both known and new units.
2. Have at least two people answer each case independently, and record their disagreements.
3. Run several model families several times.
4. Only then decide on case counts, minimum results, and how many models should review a high-impact change.
