# Benchmark rules

**Status: no published results.** The tools below work, but there are not enough cross-checked cases. Until there are, every evaluator is shown as Unverified, and there are no pass marks, weights, or approved models. The [list of cases](../examples/README.md) shows the current status of each case.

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
| Agreement with people | The same comparison, against answers from people | No |

The known and the new units belong together. A model that calls everything old has a False Novelty Rate of zero, but it recognizes no new ideas. A model that always answers UNKNOWN shows up under Held.

Always publish the number of units next to a rate.

## Cases

| Status | Meaning | Used for |
| --- | --- | --- |
| Proposed | Not enough models have confirmed the answers yet | Trying things out |
| Cross-checked | For every key question, at least three models from at least two makers gave the reference answer, and fewer than a third contradict it | Results that can be published |
| Disputed | A third or more of the models contradict a reference answer | Nothing, until the disagreement is resolved |

The models answer the key questions: whether the idea existed before, for every unit, and whether the evidence supports it, for every main claim. They get only the review sheet, which contains no answers and not even the name of the case. The model that wrote the reference answers does not count. If a text, a unit, or the wording of a key question changes, earlier reviews no longer count.

**What this cannot show.** Models can share a mistake, so agreement between models is not proof. A result says how close an evaluator comes to what other models agree on, and not how close it comes to people. A model that helped to confirm a case has an advantage on it, so its result on that case is not evidence of its quality. `score` lists the models that confirmed the cases, and it counts such cases apart. The models check only the key questions. Other answers, such as whether data is independent, come from the author of the case alone.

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
node bin/parrotomy.js lock examples/early-to-rise/bundle.json examples/early-to-rise/judgment.json -o locked.json
node bin/parrotomy.js prompt locked.json -o prompt.txt
# Save the AI's reply as replies/early-to-rise.txt, and repeat for the other examples. Then:
node bin/parrotomy.js score examples replies
```

Cross-checked and proposed cases are scored separately, and disputed cases are left out. Cases without a reply are counted as not run.

Every evaluator gets its own scores. Replies belong together only when they give the same kind, name, version, tools, and conditions. So use the same words for them in every reply. The program cannot check what a reply says about its evaluator.

## Publishing results

A submitted result needs the evaluator's name and version, tools, date, conditions, rules version, and the raw replies. Submitted results and independently reproduced results are listed separately. A submitted record does not prove that the run took place.

## Before the first official results

1. Collect cases with clear usage rights, in several genres, with both known and new units.
2. Have models from several makers [check](../CONTRIBUTING.md#check-a-case-with-your-ai) each case, and resolve the disagreements.
3. Run several model families several times, on cases that they did not help to confirm.
4. Only then decide on case counts, minimum results, and how many models should review a high-impact change.
