# Changelog

Changes to the rules are listed separately, because they can change results.

## Unreleased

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
- Contributions: an automatic check of every change (`npm run gate`), and reference answers that several AI models confirm without seeing them (`npm run review`).
- Examples that compare new texts with real old ones: Benjamin Franklin, Aesop, and Hermann Ebbinghaus. The first small cases are now in `test/cases/`.
- Commands: `bundle`, `prompt`, `report`, `check`, `lock`, `compare`, `score`.
- The first lines of a report show verified contributions and new conclusions separately. Before, a confirmed old conclusion looked like a new one.
- Reports count only sources that were read, and name the ones that could not be opened.
- Parts that were not seen, such as the pictures of a video, are also named when the evaluator suggested the format.
- `score` gives every evaluator and setup its own result, and counts cases apart that the evaluator helped to prepare.
- A bundle that says "compared within the text only" is refused when it has outside material.
- The founder's exception on GitHub covers the approval, and no longer the automatic checks.
