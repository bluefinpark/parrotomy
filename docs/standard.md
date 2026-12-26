# Evaluation standard

This document defines how Parrotomy evaluates a text. The tables come from the files in [`rules/`](../rules), which the engine and the prompts also use.

<!-- generated:version -->

Rules version: **0.3.2**

<!-- /generated -->

## Principles

1. **Originality is always evaluated**, in every genre. Fact checking is added for factual claims only.
2. **The same standard applies to people and AI.** The evaluator never sees an author label. Parrotomy does not guess who or what wrote a text, and it does not judge intent, plagiarism, or who was first in the world.
3. **An old idea can still be a contribution.** A clear explanation, a new setting, or an independent check of a known result all count. The categories below have no ranking.
4. **Unknown is a real answer.** It is shown and counted, never hidden.
5. **There is no overall score.**

## The four stages

| Stage | Who does it | Output |
| --- | --- | --- |
| Collect the material | A person or an AI | Input bundle |
| Split the text into units | An AI or a person | Unit list |
| Answer the questions | An AI or a person | Judgment record |
| Check and count | The engine | Result and report |

Each stage leaves its own record, so a difference between two results can be traced to one stage.

## Settings

Any number of options can be combined. Their order does not matter, and choosing one twice changes nothing.

<!-- generated:profiles -->

| Setting | Options |
| --- | --- |
| Content type | Informational, Educational, Academic, Journalistic, Analytical, Opinion, Creative, Entertainment, Humor, Marketing, Technical, Fiction, Other |
| Content format | Article, Social Media Post, Comment, Research Paper, Video, Podcast, Meme, Advertisement, Speech, Code, Image, Other |
| Evaluation focus | Originality, Rarity, Repetition, Factual Accuracy, Evidence Quality, Analytical Depth, Creative Contribution, Information Density |

<!-- /generated -->

These options turn on the fact-checking questions:

<!-- generated:modules -->

- Content types: Informational, Educational, Academic, Journalistic, Analytical, Opinion, Marketing, Technical, Other
- Evaluation focus: Factual Accuracy, Evidence Quality, Analytical Depth

<!-- /generated -->

With no content type and no focus, the settings are automatic: the evaluator suggests a profile, and all questions are available. The settings never change the common questions, so an earlier match stays a match under every profile.

## Units

A unit is the smallest part worth comparing: a claim, an idea, a joke's setup or punchline, a scene, a step in an argument, or a method.

- Each unit has a **lens**. `knowledge` is for factual or analytical statements, and `creative` is for jokes, stories, images, and turns of phrase. In a science video with jokes, the facts get fact checking and the jokes do not.
- Each unit has a **role**: `core`, `supporting`, or `method`.
- A repeated point is one unit with several locations. The engine finds further exact repeats by itself.
- Differences in subject, time, number, condition, negation, or cause make a different unit. So does a change of certainty that rests on new evidence.

## Answers

<!-- generated:answers -->

| Answer | Meaning |
| --- | --- |
| YES | The evidence shows it. |
| NO | The material was checked and it is not there. |
| UNKNOWN | The material or access is not enough to decide. |
| NOT_APPLICABLE | The question does not fit this unit. |

<!-- /generated -->

Every answer has a short reason. YES also needs an exact quote.

**When the evidence does not hold, the answer is withdrawn.** It becomes UNKNOWN, and the result keeps what the evaluator reported and why it was withdrawn. This happens when:

- a quote is not in the text it is attributed to, or is too short to identify a passage;
- a source does not exist, could not be opened, or was not read;
- a "came before" answer rests only on later or undated sources;
- an answer that needs a full reading was given without one;
- the unit's exact words appear in a source, although the answer says that there is no match;
- an answer says that something is new, but the quoted words also appear in an earlier or undated source;
- an answer says that data is independent, but a link says that the candidate shares it with a source.

The last two checks look for exact words and marked links. They do not find a reworded copy that nobody marked.

The engine checks that a quote exists. It cannot check that the quote means what the evaluator says it means. That remains a judgment, and the report says so. It cannot check either whether the author's own reports are true. *Supported* means that the material supports a claim, and not that the claim is true.

## Questions

<!-- generated:questions -->

### Common questions

Asked for every unit, in every genre.

**`same_idea`** Does any earlier source already contain this unit's core idea, claim, or joke mechanism?

- Only sources marked as earlier count. A match in a later source, or in one of unknown order, is recorded separately and does not change this answer. Compare meaning, not wording. Sharing a topic, a phrase, or an occasion is not enough. A change of subject, time, number, condition, negation, or cause is a real difference. So is a change of certainty that rests on new evidence. Only sounding more certain is not. Quote every earlier source that matches, one quote each.
- YES needs: At least one exact quote from a source that is earlier than the candidate.
- NO needs every readable source to be read, and at least one earlier source.
- NOT_APPLICABLE is not allowed.

**`later_or_undated_match`** Does any later or undated source contain the same core idea?

- This records spread or unclear order. It never proves that the idea came first.
- YES needs: At least one exact quote from a later or undated source.
- NO needs every readable source to be read.
- Asked only when a later or undated source exists.
- NOT_APPLICABLE is not allowed.

**`same_wording`** Does any earlier source say it in the same or nearly the same words?

- Nearly the same means that only small changes in grammar, person, or word order separate them. If the sentence was rebuilt or its key words were replaced, answer NO. Answer NOT_APPLICABLE when every matching source is in another language.
- YES needs: At least one exact quote from a source that is earlier than the candidate.
- NO needs every readable source to be read, and at least one earlier source.

**`same_structure`** Does any earlier source develop it with the same structure, such as the order of an argument, a story, or a setup and punchline?

- A structure that is standard for the genre counts as the same only when a supplied source shows it. Answer NOT_APPLICABLE for a single plain statement. (Trial wording.)
- YES needs: At least one exact quote from a source that is earlier than the candidate.
- NO needs every readable source to be read, and at least one earlier source.

**`new_context`** Does this unit move an earlier idea into a setting, audience, or use that no supplied source has?

- The idea itself has to serve a new setting, audience, or use. Telling a general idea in current words, or mentioning current things next to it, is NO. Quote the part of the candidate that shows the new setting. Answer NOT_APPLICABLE when no earlier source has the idea.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`new_combination`** Does this unit take an element of an earlier source and join it to something else in a way that no supplied source does?

- An element can be an idea, a character, an event, or a mechanism. Name the element and its source in the reason. The unit itself has to make the connection, such as a joke that links two subjects. Things that only follow each other, or that are only counted or compared, are not joined. A new point is not a combination just because no source has it. When only the setting is new, answer YES to new_context and NO here.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`new_adaptation`** Does the candidate rework an idea from another language for a new language or culture, beyond translating it?

- A literal translation is NO. Replacing a reference, a pun, or a social setting so that it works in the new language is YES.
- YES needs: At least one exact quote from the candidate.
- YES needs every readable source to be read, and at least one earlier source.
- Asked only when an earlier source is in another language.

### Knowledge questions

Asked only for units whose lens is "knowledge".

**`extends_scope`** Does this unit extend an earlier conclusion to a materially different scope or condition?

- The text must deal with the new scope. Dropping a hedge such as "often", or generalizing without support, is not an extension. Answer NOT_APPLICABLE when no earlier source has the conclusion.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`new_independent_data`** Does the candidate report data for this claim that was collected independently of every supplied source?

- A new sample, a replication, or first-hand observation counts when the text says what was observed, such as a count, a measurement, or a particular event. A general remark about people or cases is NO. So is citing the same study again. Quote the passage that reports the new data, not the claim.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word, and that source_links does not trace to a source.
- YES needs every readable source to be read, and at least one earlier source.

**`new_analysis_of_existing_data`** Does the candidate newly analyze or check data that already existed?

- Restating a published result is NO. Recalculating it, or testing it another way, is YES.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`new_link_between_sources`** Does the candidate draw a meaningful comparison or relationship between sources that none of them draws?

- Listing sources side by side is NO.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`new_interpretation`** Does the candidate offer an interpretation, hypothesis, or prediction that no supplied source has and that others could examine?

- A bare opinion with no reasoning is NO. A conclusion that the text draws from what it observed can be YES even when it goes too far, because other questions judge whether it holds. A hypothesis that is clearly labeled as one can be YES even when it is not yet proven.
- YES needs: At least one exact quote from the candidate that no earlier or undated source contains word for word.
- YES needs every readable source to be read, and at least one earlier source.

**`evidence_supports_claim`** Does evidence in the material directly support this claim?

- Quote the evidence, not the claim. Data or an observation can support a claim, including data that the candidate reports. So can a source that is responsible for the fact, such as an official notice or an expert reference page. Another text that only repeats the claim cannot. One kind of claim is its own evidence: a first-hand report of what the author did, saw, or counted. Quote the report and answer YES, but only for what it reports, and not for a cause or a general rule behind it. Answer NOT_APPLICABLE for an opinion, a clearly labeled hypothesis, or advice that only tells the reader what to do. A promised effect is a claim, even when it comes with advice.
- YES needs: At least one exact quote from the candidate or a source.

**`claim_exceeds_evidence`** Does the claim go further than its evidence, for example beyond the sample, the conditions, or a correlation?

- Quote the wording that goes too far. Answer NOT_APPLICABLE when there is no evidence to compare it with.
- YES needs: At least one exact quote from the candidate.

**`evidence_contradicts_claim`** Does any evidence in the material contradict this claim?

- Look for it actively, and quote it even when other evidence supports the claim. Evidence contradicts a claim when both cannot be true as worded. If it only raises doubt, answer NO and say so in the reason. Answer NOT_APPLICABLE only for an opinion, a clearly labeled hypothesis, or advice that only tells the reader what to do.
- YES needs: At least one exact quote from the candidate or a source.
- NO needs every readable source to be read.

**`cited_work_exists`** If the candidate cites a work for this claim, was that work found?

- A work is cited when the candidate relies on it for this claim. A passing mention is not a citation. Answer NOT_APPLICABLE when nothing is cited, and UNKNOWN when you could not look it up. Do not rely on memory.
- YES needs: At least one exact quote from a source.

**`cited_work_supports_claim`** Does the cited work itself state or show what the candidate says it does?

- Judge the text of the cited work. Answer UNKNOWN when only its title or abstract was available and that is not enough.
- YES needs: At least one exact quote from a source.

### Document questions

Asked once for the whole text when the knowledge module is on.

**`sources_traceable`** Can a reader trace the text's factual claims to identifiable sources or first-hand data?

- Quote one example.
- YES needs: At least one exact quote from the candidate.

**`method_disclosed`** Does the text say how its data or analysis was produced?

- Answer NOT_APPLICABLE when it presents no data or analysis.
- YES needs: At least one exact quote from the candidate.

**`fact_opinion_separated`** Does the text separate facts from opinion or speculation?

- Answer NOT_APPLICABLE when it contains only one of them.
- YES needs: At least one exact quote from the candidate.

**`limits_disclosed`** Does the text state the limits of its claims?

- Quote the limit.
- YES needs: At least one exact quote from the candidate.

<!-- /generated -->

## Relations to earlier material

Several relations can hold at the same time.

<!-- generated:relations -->

| Relation | Meaning | Holds when |
| --- | --- | --- |
| Repetition | Same idea in nearly the same words, with no new setting. | `same_idea` is YES and `same_wording` is YES and `new_context` is NO or NOT_APPLICABLE |
| Reformulation | Same idea in different words. | `same_idea` is YES and `same_wording` is NO |
| Translation | Same idea carried over from another language without cultural rework. | `same_idea` is YES and `same_wording` is NOT_APPLICABLE and `new_adaptation` is NO |
| Cultural Adaptation | An idea from another language, reworked for a new language or culture. | `same_idea` is YES and `same_wording` is NO or NOT_APPLICABLE and `new_adaptation` is YES |
| Recontextualization | An earlier idea in a setting that the compared sources do not have. | `same_idea` is YES and `new_context` is YES |
| Recombination | An element of an earlier source, joined to something else in a way that the compared sources do not have. | `new_combination` is YES |
| Familiar Structure | A new idea built on a structure that an earlier source has. | `same_idea` is NO and `same_structure` is YES |
| Original Creation Candidate | No match for the idea or the structure in the compared sources. | `same_idea` is NO and `same_structure` is NO or NOT_APPLICABLE and `new_combination` is NO or NOT_APPLICABLE |

<!-- /generated -->

## Order in time

- Dates can be a year, a month, or a day. If two dates overlap, the order is unknown. Sources from the same day have no known order.
- Without dates, the user can state that a source is earlier or later.
- A later source shows spread. It never shows that an idea existed before.
- If an undated source has the same idea or the unit's exact words, the engine does not accept "no earlier match".
- A source that the user marks as a repost, translation, or summary of the candidate counts as later, unless a date says otherwise.

## Rarity

<!-- generated:rarity -->

| Label | Use |
| --- | --- |
| Unseen | Every supplied source was read in full and none earlier has the idea. Always shown with the size of the comparison set. |
| Rare | Reserved. Not used yet. |
| Uncommon | Reserved. Not used yet. |
| Common | Reserved. Not used yet. |
| Widespread | Reserved. Not used yet. |
| Unknown | The material is too narrow, or was not read well enough, to estimate frequency. Observed counts are still shown. |

<!-- /generated -->

The report always gives the counts it is based on: earlier sources, distinct texts, independent origins, and dates. The labels from Rare to Widespread need tested thresholds and broad search data. Neither exists yet, so the engine does not use them.

## Independent origins

Reposts, translations, summaries, and articles about the same data share one origin. The engine groups sources that are marked as copies, sources that the evaluator links, and sources with the same text. Ten reposts add ten sources and no new origin. Only sources that were read are counted.

A link can include the candidate. Then its data is not independent of that source, and the engine does not accept "new independent data". If the candidate reuses old data and also adds its own, the link quotes the reused part. Data from the rest of the text still counts. A copy that is later than the candidate takes nothing away from it.

## Codes for factual claims

The evaluator does not choose these codes. The engine derives them from the answers.

<!-- generated:codes -->

### Novelty

Is the conclusion new?

| Code | Meaning | Boundary | Counterexample |
| --- | --- | --- | --- |
| N0 | Existing conclusion | New wording, a new example, or new data for the same conclusion is still N0. | "The effect also holds for night-shift workers" is not N0 when earlier sources studied day shifts only. |
| N1 | Extended scope or conditions | The new scope must change where or when the conclusion applies. | Repeating a study in another office of the same kind is not N1. It may be E2. |
| N2 | New conclusion candidate | It means no match in the material that was compared. It never means first in the world. | A claim that only a later source repeats can still be N2. |
| NU | Undetermined | Used when there is no earlier material, a source was not read, or the order in time is unclear. | An unread source is not proof that nothing matched. |

The first line that fits decides the code.

1. N1 when `same_idea` is YES and `extends_scope` is YES.
2. N0 when `same_idea` is YES and `extends_scope` is NO or NOT_APPLICABLE.
3. N2 when `same_idea` is NO.
4. NU when anything else.

### Evidence contribution

Is there new evidence?

| Code | Meaning | Boundary | Counterexample |
| --- | --- | --- | --- |
| E0 | No new evidence | Existing evidence is reused, or none is given. Several articles that cite one study are still one body of evidence. | A re-analysis of the study's published data is not E0. It is E1. |
| E1 | New analysis of existing data | The candidate must do the analysis, not report someone else's. | A new chart of the same numbers, with no new finding, is not E1. |
| E2 | Independent data or replication | A replication counts even when the conclusion is old. | A second article about the same experiment is not E2. |
| EU | Independence undetermined | Used when the origin of the data cannot be established, or when the record contradicts itself about it. | A clear statement of a separate sample is enough to avoid EU. |

The first line that fits decides the code.

1. E2 when `new_independent_data` is YES.
2. E1 when `new_analysis_of_existing_data` is YES.
3. E0 when `new_independent_data` is NO or NOT_APPLICABLE and `new_analysis_of_existing_data` is NO or NOT_APPLICABLE.
4. EU when anything else.

### Analytical contribution

Is there new analysis?

| Code | Meaning | Boundary | Counterexample |
| --- | --- | --- | --- |
| A0 | No new analysis | A clear summary has teaching value, but it is A0. | A stated conflict between two sources that neither mentions is not A0. |
| A1 | New link between sources | The relationship must say something that the sources do not. | A list of quotes from several sources is not A1. |
| A2 | New interpretation, hypothesis, or prediction | It must be open to examination. It does not have to be proven. | "This changes everything" is not A2. |
| AU | Undetermined | Used when the sources could not be read well enough to compare interpretations. | A hard judgment that the material does allow is not AU. |

The first line that fits decides the code.

1. A2 when `new_interpretation` is YES.
2. A1 when `new_link_between_sources` is YES.
3. A0 when `new_interpretation` is NO or NOT_APPLICABLE and `new_link_between_sources` is NO or NOT_APPLICABLE.
4. AU when anything else.

### Factual support

Is the claim supported?

| Code | Meaning | Boundary | Counterexample |
| --- | --- | --- | --- |
| Supported | Supported | The quoted evidence covers the claim as it is worded, and a check found nothing that contradicts it. | Evidence about one team does not support a claim about every team. |
| Partial | Partly supported | Some evidence supports it, but it goes too far or other evidence contradicts it. | A claim with no supporting evidence at all is Unsupported. |
| Unsupported | Unsupported | No supporting evidence was found in the material. The claim may still be true. | Evidence against the claim makes it Contradicted. |
| Contradicted | Contradicted | Evidence goes against the claim and none supports it. | Missing evidence is not contradiction. |
| NotFactual | Not a factual claim | Used for an opinion, a clearly labeled hypothesis, or advice that only tells the reader what to do. It is left out of the verified contribution count. | A factual claim that is hard to check is Unknown, not NotFactual. |
| Unknown | Unknown | Used when the evidence could not be judged, or when it was not settled whether other evidence contradicts the claim. | Evidence that was checked and found missing is Unsupported. |

The first line that fits decides the code.

1. Partial when `evidence_supports_claim` is YES and `evidence_contradicts_claim` is YES.
2. Contradicted when `evidence_contradicts_claim` is YES.
3. Partial when `evidence_supports_claim` is YES and `claim_exceeds_evidence` is YES.
4. Supported when `evidence_supports_claim` is YES and `claim_exceeds_evidence` is NO and `evidence_contradicts_claim` is NO.
5. Unsupported when `evidence_supports_claim` is NO.
6. NotFactual when `evidence_supports_claim` is NOT_APPLICABLE.
7. Unknown when anything else.

<!-- /generated -->

## Verified contribution

This count applies to factual claims only. It is not a quality score, and it is never applied to creative units.

- **Of:** all distinct core claims, including undetermined ones. Methods, supporting claims, and statements that are not factual are left out, and the report says how many.
- **Count:** claims that add at least one of a new conclusion or scope (N1, N2), new evidence (E1, E2), or new analysis (A1, A2), **and** are Supported. A claim is Supported only when somebody also looked for evidence against it and found none.
- A claim that adds several things counts once.
- The number of undetermined claims is always shown. With no core claims, there is no count.

A clearly labeled hypothesis can be a new analysis. It does not count as verified until evidence supports it.

## Repetition and wording

Evaluators can note stock phrases, templates, vague wording, padding, and repetition inside a text. Each note needs a quote and a purpose, because repetition can be deliberate: emphasis, parody, a genre convention, or a summary. Length is counted in words, or in characters for languages that do not separate words with spaces.

## Provisional parts

These parts are first versions, and they need testing: the question wording, the category boundaries, the minimum quote length, and the verified contribution formula. [GOVERNANCE.md](../GOVERNANCE.md) explains how they change.
