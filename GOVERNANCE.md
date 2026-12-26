# Governance

Anyone may use, change, and share Parrotomy. Anyone may contribute. What enters the project has to be checked first, and the amount of checking depends on how much harm a mistake could do.

## What counts as checked

| Claim | It counts when |
| --- | --- |
| The program works | The automated tests pass |
| A change leaves results alone | The change check runs the old and the new version on every case and finds no difference |
| A reference answer is right | At least three AI models from at least two makers gave the same answer without seeing it, and fewer than a third contradict it |
| A new rule is better | A case shows the problem, the change check has compared all results, and the founder agrees |
| A text may be published | Its origin and terms are stated, and a maintainer has looked at them |

No person has to confirm a reference answer. This has limits, and we state them:

- Models can share a mistake, above all models from one maker. That is why one maker is never enough, and why the model that wrote the answers does not count. *Cross-checked* means that the models agree. It does not mean that the answer is certain, or that people would agree.
- A submitted record does not prove that a model was really run. Every sheet is public, so anyone can repeat a run.
- Anyone who finds a cross-checked answer wrong can open a **Wrong judgment** issue. A good reason outweighs the number of models.

The numbers three, two, and a third are first values. They will be adjusted once there is experience.

## Fast where it is safe

- **Programs check first.** Contributors see at once what is missing. People spend their time only on what a program cannot judge.
- **Only the standard is slow.** Documents, cases, model reviews, and code need one approval.
- **Cases do not wait.** A new case is accepted as *proposed*. It becomes *cross-checked* by itself when enough models agree, and only cross-checked cases can support a published result.
- **Undo first, discuss later.** If a merged change turns out to be wrong, any maintainer of the area may revert it at once. It can come back after the problem is understood.

## Who approves

For now, the founder approves and merges every contribution. Nothing is merged automatically, and no AI can approve a merge.

This is a starting point. The founder hands over areas, such as a language, a field, the engine, or the benchmark, to people with a public history of careful work in that area. The amount of activity alone is not enough.

| Role | May do |
| --- | --- |
| Contributor | Submit and discuss changes, and check cases with an AI |
| Reviewer | Review an area. The review counts as advice |
| Area maintainer | Approve and merge changes in that area |
| Founder | Approve changes to the standard and the project settings, and appoint or remove maintainers |

- Maintainers do not approve their own changes. While the founder is the only maintainer, the founder may merge their own pull request after all checks pass.
- Someone who is inactive or repeatedly ignores these rules can lose the role, with a public explanation.
- The project does not depend on the founder's AI accounts, API keys, or servers. The public checks run without any of them, and contributors run the models that they already use.

[Maintaining](docs/maintaining.md) describes the practical steps.

## Changing the standard

The standard is everything that can change an answer or a result: the questions, codes, relations, settings, and prompts. [CONTRIBUTING.md](CONTRIBUTING.md#change-the-standard) lists the steps.

Records keep the rules version they were made with. The engine refuses a record from another version, so old and new results are never mixed.

## Disagreements

1. Discuss the case, the evidence, and the rule in the issue.
2. If a third or more of the models contradict a reference answer, the case is automatically *disputed*. It is not used for scores until the disagreement is resolved.
3. Often more models settle it. Otherwise, correct the reference answer, make the question clearer, or make the case less ambiguous. After a corrected answer, the existing reviews are compared again by themselves. Do not repeat a run to get another answer.
4. The area maintainer decides. The founder decides about the standard, and when an area has no maintainer. The reason is written down.
