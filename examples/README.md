# Examples

New texts, compared with old ones. The new texts were written for this project, and the people and events in them are invented. The old texts are real, and out of copyright. Each `case.json` names the edition.

The reference answers in `judgment.json` were drafted by an AI while the project was built. They did **not** come from running the prompt, and they count as confirmed only when other AI models have given the same answers without seeing them.

<!-- generated:cases -->

| Case | Shows | Answers by | Status | Checked by | Check it |
| --- | --- | --- | --- | --- | --- |
| [early-to-rise](early-to-rise/report.md) | A "secret" that Benjamin Franklin already printed in 1758, and the one small thing that is new | Claude Opus 5.6 | cross-checked | Claude Fable 5.2, Claude Sonnet 5.6, GPT-6.3 Astra | [Sheet](early-to-rise/review-sheet.md) |
| [forgotten-training](forgotten-training/report.md) | A finding from 1885 with new data, a new observation, and a conclusion that goes too far | Claude Opus 5.6 | cross-checked | Claude Fable 5.2, Claude Sonnet 5.6, GPT-6.3 Astra | [Sheet](forgotten-training/review-sheet.md) |
| [house-that-cried-fire](house-that-cried-fire/report.md) | An old fable in a new home: what a story borrows, and what it invents | Claude Opus 5.6 | cross-checked | Claude Fable 5.2, Claude Sonnet 5.6, GPT-6.3 Astra | [Sheet](house-that-cried-fire/review-sheet.md) |

A case is **cross-checked** when, for every key question, at least 3 AI models from at least 2 makers gave the reference answer without seeing it, and fewer than a third contradict it. It is **disputed** when a third or more contradict any answer, and **proposed** until then. Models can share a mistake, so cross-checked does not mean certain.

The key questions are `same_idea` for every unit, and `evidence_supports_claim` for every main factual claim. The other answers, such as whether data is independent, are not cross-checked.

<!-- /generated -->

Each folder contains the source texts, `case.json` (origin and terms of use), `bundle.json` (the input), `judgment.json` (the reference answers), and `reviews/` (the answers of other models), if there are any. `result.json`, `report.md`, and `review-sheet.md` are generated.

After a change to the rules or the engine, run `npm run sync` to generate the results again, and review the difference.

The small texts that only test the program are in [test/cases](../test/cases/README.md).
