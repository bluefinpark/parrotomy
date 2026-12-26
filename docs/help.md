# Help

## Which version should I use?

| | Lite | Engine |
| --- | --- | --- |
| Install | Nothing | Node.js 22.12 or later |
| You get | An answer in your AI chat | A checked report and a data file |
| Quotes are checked | No | Yes |
| Counts are repeatable | No | Yes, for the same answers |

Both use the AI you already have. Parrotomy never asks for an API key.

If your AI can run commands on your computer, give it the [agent instructions](../prompts/agent.md), and it can do all the steps for you.

## Use Lite

Copy the prompt from [Parrotomy Lite](../prompts/lite.md) into your AI, then send your text and say "Parrotomy this".

The result is better if you add:

- **earlier material** to compare it with
- **the date** of your text, or "I am publishing it today"
- **settings**, such as "Humor, Comment, focus on Originality"

## Check the result with the engine

Open a terminal in the Parrotomy folder. Save your text and each piece of earlier material as plain text files.

### 1. Collect

```sh
node bin/parrotomy.js bundle --candidate my-text.txt --earlier older.txt -o bundle.json
```

Say what you know about the time order of each file:

| Option | Use it when |
| --- | --- |
| `--earlier FILE` | You know that it is older than your text |
| `--later FILE` | You know that it is newer |
| `--dated 2024-05=FILE` | You know its date. Also give the date of your text with `--date` |
| `--undated FILE` | You do not know |

You can repeat each option. If the order is unknown, Parrotomy will not say that your text or the other one came first.

### 2. Ask your AI

```sh
node bin/parrotomy.js prompt bundle.json -o prompt.txt
```

Paste everything in `prompt.txt` into your AI. Save its whole reply as `reply.txt`. It does not matter if there is other text around the data.

### 3. Get the report

```sh
node bin/parrotomy.js report bundle.json reply.txt -o report.md --json result.json
```

`report.md` is for reading. `result.json` holds the same results for other programs.

## Settings

Settings are optional. Without them, your AI suggests some, and the report shows what was used. You can combine as many as you like:

```sh
node bin/parrotomy.js bundle --candidate clip.txt --earlier page.txt --type Educational --type Humor --format Video --focus "Factual Accuracy" -o bundle.json
```

The [standard](standard.md#settings) lists every option. Originality is always evaluated. Fact checking applies to factual claims only, so a joke in a science video is not asked for citations.

## Read the report

- **The first lines** give the totals. A "verified contribution" can be a new conclusion, new evidence, or new analysis. So a text that confirms an old conclusion with its own data has a contribution but no new conclusion.
- **What already existed** shows your text and the earlier source side by side.
- **How common it is** counts what was seen in the compared material. It does not estimate how common something is in the wider world.
- **What is actually new here** says what your text adds. "But" marks a new claim without enough support.
- **What could not be determined** lists the open points. They are not failures.
- **Claims and evidence** appears for factual texts. "Verified contribution: 2 of 3" means that two of the three main claims add something new and have enough evidence. It is not a grade.
- **How this was checked** shows the sources, the settings, and the evaluator. "Unverified" means that nobody has measured how well this AI evaluates.
- **Problems in the record** appears when an answer had broken evidence. Those answers became UNKNOWN.

## Common problems

| Message | What to do |
| --- | --- |
| `No complete JSON record was found` | The reply was cut off, or the AI wrote something else. Ask it to send the complete JSON again. |
| `The record belongs to other input` | The bundle changed after you made the prompt. Create the prompt again, and use the new reply. |
| `The quote ... does not appear` | The AI changed or invented a quote. Send it the message, and ask it to correct the quote or its answer. |
| `is missing "..."` | The AI left out a required field. Send it the message, and ask for a corrected reply. |

## Privacy

The engine works on your computer and sends nothing. The prompt contains your text and your sources, so pasting it into an AI sends them to that AI's provider. Author names are left out of the prompt. Reports contain quotes from your sources, so check a report before you share it.
