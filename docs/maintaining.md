# Maintaining

## Set up the repository once

The files in `.github/` do nothing until the repository on GitHub uses them.

1. In **Settings > Rules > Rulesets**, import both files. `.github/ruleset-main.json` applies to everyone, including the founder: changes need a pull request and the check named **Required checks**. `.github/ruleset-approval.json` also asks for an approval from the owner of the area. Only this second set has an exception for the founder, who cannot approve their own pull requests. Do not add an exception to the first set, because an exception covers every rule of its set.
2. In **Settings > Actions > General**, require approval before workflows from outside contributors run.
3. In **Settings > General**, turn off auto-merge.
4. In the security settings, turn on **private vulnerability reporting**. `SECURITY.md` sends people to it.
5. Open a small pull request, and confirm that **Required checks** runs and that the merge is blocked while it fails, also for the founder.

Everyone who merges on the website should first turn on **Keep my email addresses private** in the email settings of their own GitHub account. Otherwise, the merge can publish their address in the history.

## Handle a pull request

1. Open the summary of the **change** job. It names the parts that changed, who must approve them, what must be fixed, and what a person must check.
2. Look at the points under "A person must check". The program could not decide those.
3. For a change to the standard, read the comparison of all results. If a key question changed, the cases go back to *proposed* until models have answered the new wording.
4. Merge, or say what is missing. Squash the commits, so that `main` has one commit for each change.

A pull request by the founder stays blocked after all checks pass, because nobody else can approve it yet. The founder then uses the exception in the second rule set:

```sh
gh pr merge NUMBER --squash --admin --match-head-commit COMMIT
```

`COMMIT` is the full ID of the commit that was checked. The first rule set has no exception, so this command does not replace **Required checks**.

Pay close attention to changes in `.github/` and `scripts/`. The change check runs from `main`, but a merged change to these files affects every later check. A pull request can also change its own workflow file, so look at that file first if it is part of the change.

## Add a model review from an issue

Save the reply as a file, without changing it. Then run:

```sh
npm run review -- CASE --model "NAME VERSION" --maker MAKER --by GITHUB_NAME --setup "APP" --issue ISSUE_NUMBER --reply reply.txt
```

The command refuses a reply that is incomplete or belongs to an older sheet. Afterwards run `npm run sync`, which updates the list of cases.

Enter the model's name and version without settings. The list of makers is in `schemas/review.schema.json`.

If many reviews of one case come from one unknown person, repeat one of the runs before you merge.

## Hand over an area

1. Agree with the person, and give them write access to the repository. GitHub ignores code owners without it.
2. Add a line below the first one in `.github/CODEOWNERS`. The last matching line applies:

   ```text
   /src/                @NAME
   /examples/some-case/ @NAME
   ```

3. Leave `rules/`, `prompts/`, `src/prompt.js`, `scripts/`, `.github/`, and `GOVERNANCE.md` with the founder. If a new line covers one of them, repeat the founder's line for it further down.

Code can change results too. The change check then lists the evaluation standard, and the founder has to approve as well. GitHub does not enforce this by itself, so area maintainers must watch for it.
