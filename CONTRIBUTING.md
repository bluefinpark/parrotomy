# Contributing

You can help without writing code. Good cases and corrected judgments are the most useful contributions right now.

Use English in issues, pull requests, and files, so that everyone can review them.

By contributing, you agree that your work is shared under the [license of the part](README.md#license) that you change. You keep your copyright.

## Without code

| You want to | Use |
| --- | --- |
| Report a wrong or unfair judgment | The **Wrong judgment** issue form |
| Suggest a test case, an earlier source, or a counterexample | The **Test case** issue form |
| Report a program error | The **Bug** issue form |

Only submit text that you wrote or that you may share, and name its source and terms of use. For other material, describe the case and link to the source. Leave out private information.

Cases in other languages are welcome. Say who owns the material and how it may be used. It may have to stay outside this repository.

## With code

You need Node.js 22.12 or later. There is nothing to install.

```sh
npm test         # all tests
npm run check    # generated files are current, and no private data or keys are included
npm run sync     # generate documents and example results again
```

- `rules/` is the only place to change questions, codes, and settings. Run `npm run sync` afterwards.
- Files in `src/` must stay free of dependencies, network access, and file access.
- Fix causes, not symptoms. Do not loosen a test to make it pass.

## What each kind of change needs

| Change | Needed |
| --- | --- |
| Documents | `npm run check` |
| Code | The above, `npm test`, and a test that fails without the change |
| Questions, codes, prompts, or settings | All of the above, a case that shows the problem, and the result before and after. Raise `rules_version` when an existing record could give a different result |

If you used an AI to evaluate or review, give its name, version, tools, and settings. Include failed and undetermined results too. An AI review helps, but it does not replace the tests or a person's review.

## Review before you submit

Run the checks on your own computer first, and fill in the pull request form. Nobody needs an AI subscription to contribute, and the public checks use no AI.
