# Changelog

Changes to the rules are listed separately, because they can change results.

## Unreleased

### Rules 0.3.2

- `evidence_supports_claim` and `evidence_contradicts_claim` now say that advice which only tells the reader what to do is NOT_APPLICABLE. In `padded-advice`, the reference already treated such a unit (U2) that way, but no question said so.
- This showed when three models answered the full prompt for two texts that had not been used to write the rules: a joke, and an advertisement for coffee with a handbill from 1652 among its sources. The texts are not in this repository. The reference answers were fixed before the run, and all 21 answers about earlier ideas matched them. The advice "don't drink it after dinner, unless you plan to stay up" did not: one model took the test in the advertisement as evidence for it, so advice from 1652 became a verified contribution.
- With the new wording, all three models left the advice out, and their contribution counts match the reference. This was one run each, on the text that had shown the problem.
- `evidence_supports_claim` is a key question, so three models reviewed `early-to-rise` and `forgotten-training` again. All of them gave the reference answers.
- Still open: in the advertisement, all three models said YES to `same_structure` for two units where the reference said NOT_APPLICABLE. No category or count changed because of it.

### Rules 0.3.1

- `evidence_supports_claim` now says that a first-hand report is evidence for what the author did, saw, or counted, and for nothing beyond that. In `early-to-rise`, the author reports two dated events (U2). In each of two runs, one of three models answered NO, because the only evidence was the claim itself. Measurements that a text reports about its own experiment already counted, so the same now holds for a single event.
- The report now says that nobody checked whether the author's own reports are true.
- This is a key question, so three models reviewed `early-to-rise` and `forgotten-training` again. All of them gave the reference answers. `house-that-cried-fire` does not use the question, so its reviews still count.
- The models had agreed on the review sheets before, too. They disagreed only when they answered the full prompt, so each of them answered that three times with the new wording, for `early-to-rise`. All 9 replies said YES, and before, 4 of 6 did. Every reply led to the same contribution count. Other texts have not been tried yet.
- Corrected in `early-to-rise`: the summary of U2 spoke of "a month of 5 a.m. alarms". The text says only that the alarm was set on March 1. GPT-6.3 Astra had pointed this out in all three replies. Three models reviewed the corrected sheet.

### Rules 0.3.0

Three models answered the prompt of rules 0.2.0 for all three examples. In some answers, all of them differed from the reference. Where the question was loose, it is now more precise. Where the models were right, the reference answer is corrected.

- **`new_combination`** now asks whether a unit takes an element of an earlier source and joins it to something else. Before, almost any new point passed. In `forgotten-training`, all three models called a plain comparison of two counts a new combination.
- **`new_context`** now says that telling a general idea in current words is not a new setting. In `early-to-rise`, old advice passed because the post mentions an app and an alarm.
- **`new_independent_data`** now needs a count, a measurement, or a particular event. In `early-to-rise`, a general remark about "people I know" passed as data for two models.
- **`new_interpretation`** now says that a conclusion which goes too far can still be a new interpretation. Other questions judge whether it holds.
- Corrected answers in `forgotten-training`: U1 is worded for everything that people learn by heart, and its evidence is narrower. It is now Partly supported, so the text has 1 verified contribution of 3, and not 2. The conclusion in U3 counts as a new interpretation without support.
- Corrected answer in `house-that-cried-fire`: U3 joins the call for help from the fable to a confession, so it is a Recombination.

The key questions did not change, so the reviews of the examples still count.

Afterwards, each model answered the new prompt once. Of 270 answers, 5 differ from the reference, and 26 did before. NO and NOT_APPLICABLE count as the same here. Nine of the 26 were settled by the corrected answers, and the rest of the difference came with the new wording. The same texts showed the problem and tested the solution, so this does not show that the wording works for other texts.

Left open here, and taken up in rules 0.3.1: in `early-to-rise`, the models do not agree whether a personal report is evidence for itself (U2).

### Rules 0.2.0

A check that was skipped, failed, or contradicted itself could count in favor of a text. Now it leaves the result open. No result of an existing case changes. The problems show when one answer in a case is changed:

- **Evidence against a claim.** In `independent-replication`, U1 stayed Supported when nobody had settled whether other evidence contradicts it. Supported now needs a NO to `evidence_contradicts_claim` and to `claim_exceeds_evidence`.
- **Shared data.** In `reworded-claim`, a record could say that the candidate uses the same data as S1, and also that its data is independent (E2). The second answer is now withdrawn. A link can quote the part that is shared, so that a new sample in the same text still counts.
- **Quotes that show something new.** They no longer count when an earlier or undated source contains the same words. A text that copies an existing adaptation word for word is no longer a new adaptation.
- **Undated copies.** An exact copy without a date now leaves the order open, even when the evaluator misses it. `later_or_undated_match` can no longer be NOT_APPLICABLE, because it is asked only when such a source exists.
- **Scripts without spaces.** An exact copy inside a longer sentence was not found in Chinese, Japanese, or Thai, nor in Korean when an ending followed. These languages are still not tested with real material.
- A source that the user marks as a repost, translation, or summary of the candidate counts as later, unless a date says otherwise.

### Rules 0.1.1

- `same_idea` now says that only sources marked as earlier count. In the case `padded-advice`, the only match is a source without a date. Two models answered UNKNOWN there, because the question did not say how to treat it. The match is still recorded, by `later_or_undated_match`.

### Rules 0.1.0

- First version of the questions, codes, relations, and settings.

### Program 0.1.0

- First working path from text files to a checked report.
- Licenses: Apache 2.0 for the program, rules, and prompts. CC BY 4.0 for documents and examples.
- Contributions: an automatic check of every change (`npm run gate`), which also lists every reference answer that a change corrects, and reference answers that several AI models confirm without seeing them (`npm run review`).
- Examples that compare new texts with real old ones: Benjamin Franklin, Aesop, and Hermann Ebbinghaus. The first small cases are now in `test/cases/`.
- Commands: `bundle`, `prompt`, `report`, `check`, `lock`, `compare`, `score`.
- The first lines of a report show verified contributions and new conclusions separately. Before, a confirmed old conclusion looked like a new one.
- Reports count only sources that were read, and name the ones that could not be opened.
- Parts that were not seen, such as the pictures of a video, are also named when the evaluator suggested the format.
- `score` takes the name of the evaluator from the person who ran it, because models often state their own name wrongly. It counts cases apart that the evaluator helped to prepare, and it never adds up replies that contradict each other about their evaluator.
- Sources as long as a book are checked in seconds. Before, the time grew with the square of the length, and a source of one million characters took more than two minutes.
- When a claim is only partly supported or contradicted, the report gives the reason that limits it. Before, it gave the reason that supports it.
- A bundle that says "compared within the text only" is refused when it has outside material.
- The founder's exception on GitHub covers the approval, and no longer the automatic checks.
