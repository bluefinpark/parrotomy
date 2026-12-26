# Changelog

Changes to the rules are listed separately, because they can change results.

## Unreleased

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
