# Contributing

Everyone may contribute. You do not need permission, an agreement to sign, or an AI subscription. What counts is whether a contribution can be checked, not who sends it or how it was made.

The checks run by themselves and tell you what is missing, so you do not have to wait for a person to find out.

By contributing, you agree that your work is shared under the [license of the part](README.md#license) that you change. You keep your copyright. Please use English, so that everyone can review it.

## Without code

| You want to | Do this |
| --- | --- |
| Check a case with your AI | [Give it a review sheet](#check-a-case-with-your-ai). This helps most right now |
| Report a wrong or unfair judgment | Open a **Wrong judgment** issue |
| Suggest a case, an earlier source, or a counterexample | Open a **Test case** issue |
| Report a program error | Open a **Bug** issue |

### Check a case with your AI

An AI drafted the reference answers of the first cases, and they may be wrong. So other AI models answer the same questions without seeing them, and a program compares the results. Nobody has to answer the questions by hand.

1. Choose a case in the [list of cases](examples/README.md) that your model has not checked yet, and open its **sheet**.
2. Copy the whole sheet into a new chat with your AI. Give it nothing else.
3. Send the reply in a **Model review** issue, without changing it.

One model is enough. Use the most capable one you have, because small models change their answers more often from run to run. The results of different people add up. Models from makers that are not in the list yet help most.

Send the first complete reply, even if it differs from the reference answers. Do not repeat a run until it agrees. A disagreement is a valuable result: it shows that an answer or a question may be wrong.

If your AI has a command line, one command asks it about every case. Then send the new files as a pull request:

```sh
npm run review -- all --model "NAME VERSION" --maker MAKER --by YOUR_GITHUB_NAME --setup "APP AND SETTINGS" --run "COMMAND THAT READS A PROMPT"
```

For a reply that you copied from a chat, use the name of the case instead of `all`, and `--reply reply.txt` instead of `--run`.

## With code

You need Node.js 22.12 or later. There is nothing to install.

```sh
npm test         # all tests
npm run check    # generated files are current, and nothing private is included
npm run gate     # what your change still needs, compared with main
npm run sync     # generate documents and example results again
```

- `rules/` is the only place to change questions, codes, and settings.
- Files in `src/` must stay free of dependencies, network access, and file access.
- Fix causes, not symptoms. Do not loosen a test to make it pass.
- Keep a change small and about one thing. Small changes are merged sooner.

## What each change needs

`npm run gate` applies these rules, and so does every pull request.

| Change | Checked by program | Checked by a person |
| --- | --- | --- |
| Documents | Generated parts are current, nothing private is included | One approval |
| Model review | Correct format, the current sheet, and sent by the person who ran the model. The status of the case follows by itself | One approval |
| New case | Texts, origin, and terms are complete | One approval. It starts as *proposed*, so nobody has to wait for other models |
| Corrected reference answer | Every changed answer is listed, with the results that follow from it | One approval. The reason must show that the old answer was wrong |
| Code | All tests pass, and no result of an existing case changes | One approval, and a test that fails without the change |
| Questions, codes, settings, prompts, or anything that changes a result | A higher rules version, a reason in the changelog, a case that shows the problem, and a comparison of all results. If a key question changes, the models have to answer it again | The founder decides |

### Add a case

Create a folder in `examples/` with the texts as `.txt` files, `bundle.json`, `judgment.json`, and `case.json`. Use an existing case as a model. In `case.json`, say where each text comes from and under which terms it may be shared. If you do not know the terms, open a **Test case** issue with a link instead.

A good example is a text that people recognize from daily life, compared with a real older one. Works that are out of copyright are safe sources. Copy them from a reliable edition, not from memory.

If a case only shows how the program should handle a rule, put `bundle.json` and `judgment.json` in `test/cases/` instead.

Cases in other languages are welcome. They may have to stay outside this repository, so please open an issue first.

### Change the standard

1. Add or name a case that the current rules handle badly.
2. Change `rules/`, raise `rules_version`, and run `npm run restamp` and `npm run sync`.
3. Add a section `### Rules X.Y.Z` to [CHANGELOG.md](CHANGELOG.md) that says why, and names the case.
4. Run `npm run gate`, and explain the results that change, including those that get worse.

Labels and explanations that change no answer need no new version.

## Using AI

You may use AI to write code, documents, or cases. Say which model, version, and tools you used. AI models confirm the reference answers of cases. They do not approve changes: a maintainer merges every pull request.
