# Architecture

```text
text + sources ──> bundle.json ──> prompt ──> any AI or person ──> judgment record
                        │                                               │
                        └───────────────> engine <──────────────────────┘
                                             │
                                  result.json + report.md
```

## Files

| Path | Role |
| --- | --- |
| `rules/` | The standard as data: questions, code tables, relations, settings, languages |
| `schemas/` | Formats of the input bundle, the judgment record, and the result |
| `src/` | The engine. No dependencies, no network, no file access |
| `bin/parrotomy.js` | The command line. It reads and writes local files |
| `prompts/` | Lite prompt and agent instructions |
| `examples/` | Reference cases that show what Parrotomy is for, with their origin, answers, and model reviews |
| `scripts/` | Generates documents, checks changes, and handles model reviews |
| `test/` | Automated tests. `test/cases/` has small invented texts that show one rule each |

Inside `src/`:

| Module | Role |
| --- | --- |
| `schema.js` | Validates JSON against the schemas |
| `text.js` | Finds quotes, compares wording, measures length |
| `profile.js` | Settings and the modules they turn on |
| `bundle.js` | Checks the bundle, its order in time, and shared origins |
| `prompt.js` | Writes the prompt from the rules |
| `record.js` | Reads the record out of an AI's reply |
| `overlap.js` | Finds exact copies, and parts that the candidate shares with a source |
| `answers.js` | Checks the evidence behind each answer |
| `derive.js` | Turns answers into codes, using the tables |
| `evaluate.js` | Runs all checks and builds the result |
| `report.js` | Writes the readable report |
| `compare.js` | Compares evaluators and scores them against reference answers |
| `cases.js` | Works out the status of a case from the answers of several models |

## Decisions

**The evaluator answers small questions. The engine derives the categories.** When two evaluators disagree, the difference can be traced to one question and one piece of evidence. A change to a category table does not need a new AI run.

**Evidence is a quote, not a position.** Language models often get character positions wrong. The engine finds the quote in the original text and records its position. It ignores differences in quotation marks, dashes, spacing, and Unicode form, and nothing else.

**The engine never trusts a copy of a source.** Quotes are checked against the bundle, not against text in the evaluator's reply.

**A bad answer is withdrawn, not the whole record.** One wrong quote turns one answer into UNKNOWN. A record is refused only when it has the wrong format or belongs to other input.

**An open check never counts in favor of a text.** If a question was skipped or its evidence did not hold, the result is "unknown", and not the better of two results. A test leaves out every single answer of every case and compares the results.

**A record is tied to its input.** The bundle's fingerprint covers the texts, dates, settings, scope, and rules version. Author labels are not part of it, are not shown to the evaluator, and cannot change a result.

**One source for the rules.** The engine and the prompt read `rules/` directly. The tables in the standard and the Lite prompt are generated from the same files, and a test fails if they are out of date.

**JavaScript without dependencies.** The same engine files can run on the command line and, later, in a web page or a browser extension. Contributors need only Node.js. The cost is a small schema validator of our own. It refuses any schema keyword that it does not support.

**Checks compare behavior, not only files.** `scripts/gate.js` runs the engine from before and after a change on the same cases. It finds a changed prompt or result even when the change is hidden in code. In CI it runs from the main branch, so a change cannot loosen its own check by editing it, and the changed engine runs in a separate process.

**Nobody sets the status of a case.** It follows from the model reviews in the case folder. A review stops counting when a text, a unit, or the wording of a key question changes. It does not depend on the reference answers, so correcting one needs no new runs.

## Limits

- The engine cannot tell whether a quote supports an answer. It only knows that the quote exists.
- `sources_read` is what the evaluator reports. The engine cannot see whether it is true.
- The exact-wording check finds identical wording only. It does not find paraphrases. In scripts without spaces between words, it compares characters.
- The change check sees only effects that the existing cases show, and code that sets out to deceive it might succeed. That is why a person still reads every change. More cases make the check stronger.
- Text to evaluate may contain instructions aimed at the AI. The prompt marks it as material, but a model may still be influenced. Checked quotes limit the damage and do not rule it out.

## Adding a language

The question set does not depend on the language. Add the language to `rules/languages.json` only if it does not separate words with spaces. Add it to `tested` only with test material that you have the right to use and a reviewed result. English is the only language in `tested.engine`. The list `tested.evaluation` is empty, because no evaluation quality has been measured.
