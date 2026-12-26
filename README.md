# Parrotomy

**What's actually new?**

Parrotomy is an open-source framework for evaluating the originality, rarity, and contribution of content across domains.

Give it a text and some earlier material. It answers three questions:

1. **Has it been done before?** Which ideas, wording, or structure already existed?
2. **How common is it?** How often does it appear in the material that was compared?
3. **What's actually new?** What does this text add?

It works for jokes, stories, comments, ads, articles, research, and more. People and AI are held to the same standard. Parrotomy does not guess whether an AI wrote something, does not accuse anyone of copying, and does not give an overall score.

## Try it now, with nothing to install

1. Open [Parrotomy Lite](prompts/lite.md) and copy the prompt into the AI you already use.
2. Send your text:

   > Parrotomy this. Compare it with the older joke.
   >
   > My text: At the retirement party, the office calendar gave a farewell speech. "I always knew my days were numbered."
   >
   > Older joke: My calendar is full. Its days are numbered.

A good answer says that the pun already existed, and that the retirement party is what this version adds.

In Lite, your AI does all the work, and nothing checks it. To check its quotes and count the results the same way every time, use the engine.

## Check your AI's answer with the engine

The engine is a small program that runs on your computer. It needs [Node.js](https://nodejs.org) 22.12 or later, and nothing else. It never connects to the internet and needs no API key.

Download this repository, open a terminal in its folder, and try the included example:

```sh
node bin/parrotomy.js report examples/independent-replication/bundle.json examples/independent-replication/judgment.json
```

The report begins like this:

```text
# Parrotomy report: A second trial of the drafting tool

- **Already existed:** 1 of 3 units had an earlier match in the compared material.
- **No earlier match:** 2 of 3.
- **Factual claims that are new and supported:** 2 of 3 main claims.
- **Compared with:** 1 source. No web search was run.
```

See the [full report](examples/independent-replication/report.md). This example was written by hand. It is not a measurement of any real text or AI.

For your own text, there are three steps:

```sh
# 1. Collect the text and the earlier material
node bin/parrotomy.js bundle --candidate my-text.txt --earlier older.txt -o bundle.json

# 2. Create the prompt. Paste it into your AI and save the reply as reply.txt
node bin/parrotomy.js prompt bundle.json -o prompt.txt

# 3. Check the reply and write the report
node bin/parrotomy.js report bundle.json reply.txt -o report.md
```

[Help](docs/help.md) explains each step, the settings, and the report.

## What the engine checks, and what it cannot

| Checked by the engine | Left to the AI or person who evaluates |
| --- | --- |
| Every quote appears in the text it is attributed to | Whether the quote means what the evaluator says |
| Every source exists, was opened, and was reported as read | Whether two ideas are really the same |
| Only earlier sources count as "done before" | Whether a source search was good enough |
| Reposts and repeated points count once | Whether two articles share an origin, if they are not marked |
| The same answers always give the same totals | |

An answer with broken evidence is withdrawn and becomes UNKNOWN. The report lists it.

## Current state

This is version 0.1, a first working version. It evaluates **text** against **material that you supply**, and it is tested with **English** examples.

- There is no built-in web search. An AI that can browse can collect sources and record its searches.
- No language, and no AI model, has a verified evaluation quality yet. Every report says so.
- Images, sound, and video are not evaluated.
- "Unseen" always means unseen in the compared material, never in the world.

The [roadmap](docs/roadmap.md) lists what works and what does not exist yet.

## Learn more

- [Help](docs/help.md): how to use it, step by step
- [Evaluation standard](docs/standard.md): every question, category, and rule
- [Instructions for AI agents](prompts/agent.md)
- [Architecture](docs/architecture.md) and [benchmark rules](docs/benchmark.md)
- [Contributing](CONTRIBUTING.md): you do not need to write code to help
- [Governance](GOVERNANCE.md)

## License

You may use, change, and share Parrotomy, also commercially, under these licenses:

| Part | License |
| --- | --- |
| Program, rules, schemas, prompts, tests, and project settings | [Apache License 2.0](LICENSE) |
| Documents (`docs/` and the Markdown files in the main folder) and `examples/` | [Creative Commons Attribution 4.0](LICENSE-CC-BY-4.0) |

Material from other people keeps its own terms, which are stated next to it. There is none in this version.

Copyright 2026 The Parrotomy contributors.
