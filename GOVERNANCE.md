# Governance

## Now

The founder approves and merges every outside contribution. Automated checks and AI reviews inform that decision and never replace it. Nothing is merged automatically.

The project does not depend on the founder's AI accounts, API keys, or servers. The public checks run without any of them.

## Changing the standard

The standard is made up of the questions, codes, relations, settings, and prompts.

1. Open an issue with a real case that the current rule handles badly.
2. Show the result before and after, including cases that get worse.
3. A person who did not write the change reproduces the result.
4. The change is recorded in [CHANGELOG.md](CHANGELOG.md), with the reason and the new `rules_version`.

Records keep the rules version they were made with. The engine refuses a record from another version, so old and new results are never mixed.

## Delegating

Areas can get their own maintainers: a language, a field, or a module such as the engine or the benchmark. The founder appoints maintainers based on a public history of careful contributions and reviews in that area. The amount of activity alone is not enough.

| Step | May do |
| --- | --- |
| Contributor | Submit and discuss changes |
| Reviewer | Review an area. The review counts as advice |
| Area maintainer | Approve and merge changes in that area |
| Founder | Approve changes to the standard and to this document, and appoint or remove maintainers |

Maintainers do not merge their own changes to the standard. Someone who is inactive or repeatedly ignores these rules can lose the role, with a public explanation.

## Disagreements

1. Discuss the case, the evidence, and the rule in the issue.
2. If reviewers still disagree, record both judgments. A disputed case is marked as disputed and is not used to score evaluators.
3. The area maintainer decides. The founder decides about the standard, and when an area has no maintainer. The reason is written down.
