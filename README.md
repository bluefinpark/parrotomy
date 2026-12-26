# Parrotomy

**What's actually new?**

Parrotomy is an open-source framework for evaluating the originality, rarity, and contribution of content across domains.

Give it a text and some earlier material. It answers three questions:

1. **Has it been done before?** Which ideas, wording, or structure already existed?
2. **How common is it?** How often does it appear in the material that was compared?
3. **What's actually new?** What does this text add?

## An example

A post promises something new:

> Nobody talks about this, so I will.
>
> The healthiest, richest, and smartest people I know share one secret. They go to bed early. They get up early. That's it. That's the whole secret.

Compared with an essay by Benjamin Franklin, the report says:

```text
- This text: “The healthiest, richest, and smartest people I know share one secret. They go to bed early. They get up early.”
- Earlier, in S1 (The Way to Wealth, 1758): “early to bed, and early to rise, makes a man healthy, wealthy, and wise”
```

The post is not worthless. It also tells one personal story, and the report lists that as new. Read the [full report](examples/early-to-rise/report.md), or see what is new in [a story about a lying house](examples/house-that-cried-fire/report.md) and in [an experiment at work](examples/forgotten-training/report.md).

Parrotomy works for jokes, stories, comments, ads, articles, research, and more. People and AI are held to the same standard. It does not guess whether an AI wrote something, does not accuse anyone of copying, and does not give an overall score.

## Try it now, with nothing to install

1. Open [Parrotomy Lite](prompts/lite.md) and copy the prompt into the AI you already use.
2. Send your text:

   > Parrotomy this. Compare it with the older text.
   >
   > My text: The healthiest, richest, and smartest people I know share one secret. They go to bed early. They get up early. On March 1, I set my alarm for 5 a.m. By March 31, I had finished the grant application that I had been putting off since last summer.
   >
   > Older text (Benjamin Franklin, 1758): Early to bed, and early to rise, makes a man healthy, wealthy, and wise.

A good answer says that the advice is old, and that only the personal story is new.

In Lite, your AI does all the work, and nothing checks it. To check its quotes and count the results the same way every time, use the engine.

## Check your AI's answer with the engine

The engine is a small program that runs on your computer. It needs [Node.js](https://nodejs.org) 22.12 or later, and nothing else. It never connects to the internet and needs no API key.

Download this repository, open a terminal in its folder, and try the example from above:

```sh
node bin/parrotomy.js report examples/early-to-rise/bundle.json examples/early-to-rise/judgment.json
```

The report begins like this:

```text
# Parrotomy report: The secret of successful people

- **Already existed:** 1 of 2 units had an earlier match in the compared material.
- **No earlier match:** 1 of 2.
- **Verified contribution:** 1 of 2 main claims. That means a new conclusion, new evidence, or new analysis, with enough support.
- **Supported new conclusions:** 1 of 2 main claims.
- **Compared with:** 2 sources. No web search was run.
```

The post is invented, and Franklin's text is real. An AI drafted the answers while the project was built, so the example is not a measurement of any model.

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
| Exact copies are noticed, even if the evaluator misses them | Whether a reworded text is a copy |
| Reposts and repeated points count once | Whether two articles share an origin, if they are not marked |
| The same answers always give the same totals | Whether the author's own reports are true |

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
- [Governance](GOVERNANCE.md): what counts as checked, and who decides
- [Security](SECURITY.md): how to report a security problem privately

## Take part

Everyone may contribute, with or without code. There is no agreement to sign, and no paid AI is needed. Automatic checks tell you at once what a change still needs.

The most useful thing right now takes a few minutes: [give one review sheet to your AI](CONTRIBUTING.md#check-a-case-with-your-ai), and send us its reply. Reference answers become a standard only when models from different makers have confirmed them without seeing them.

## License

You may use, change, and share Parrotomy, also commercially, under these licenses:

| Part | License |
| --- | --- |
| Program, rules, schemas, prompts, tests, and project settings | [Apache License 2.0](LICENSE) |
| Documents (`docs/` and the Markdown files in the main folder) and `examples/` | [Creative Commons Attribution 4.0](LICENSE-CC-BY-4.0) |

Material from other people keeps its own terms, which are stated in the `case.json` next to it. In this version, that is only old text in the public domain.

Copyright 2026 The Parrotomy contributors.
