# Examples

All texts were written for this project. The studies, people, and places are fictional. The answers in `judgment.json` were written by hand to show the format. They are **not** model output, and no second person has reviewed them yet.

| Example | Shows |
| --- | --- |
| [reworded-claim](reworded-claim/report.md) | New wording is not a new conclusion |
| [independent-replication](independent-replication/report.md) | An old conclusion with new evidence, a new finding, and an unsupported generalization |
| [calendar-joke](calendar-joke/report.md) | An old pun in a new setting, with no fact checking |
| [padded-advice](padded-advice/report.md) | One tip said three times, a repost, a later post, an undated match, and a small new finding |
| [science-clip](science-clip/report.md) | Facts and a joke in one video transcript, each evaluated in its own way |

Each folder contains the source texts, `bundle.json` (the input), `judgment.json` (the answers), and the generated `result.json` and `report.md`.

After a change to the rules or the engine, run `npm run sync` to generate the results again, and review the difference.
