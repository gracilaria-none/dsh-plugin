---
name: confirm-and-track
description: Restate a requirement and get it confirmed, keep an ordered checklist that is ticked off one item at a time, and research existing solutions before writing anything.
whenToUse: Use at the start of any request that changes files, installs software, or otherwise has side effects, and whenever the plan should be visible while it runs.
---

# Confirm, plan, research, track

Use this whenever a user states a requirement that changes files, installs something,
or otherwise has a side effect.

## 1. Restate and confirm

Write one short block before any side effect:

- **Goal** — what the user wants, in one sentence.
- **Scope** — what is in, and what is explicitly out.
- **Acceptance** — how the user will know it is done.
- **Assumptions** — anything you had to fill in, each as a question you would ask.

Then call `ask_user_question` with that restatement and the real open choices. Wait for
the answer. A full-access / never-ask policy does not cancel this step: it only removes
per-tool approval prompts.

## 2. Plan, then tick off

Call `todo_write` with 3–8 ordered items, each an imperative line naming a verifiable
result ("build the bundle skeleton", not "work on the plugin"). Keep exactly one item
`in_progress`. Rewrite the whole list on every change; mark `completed` immediately,
never in a batch at the end.

## 3. Research before writing

Search for prior art first: a plugin or skill that already does this, a library that
implements it, or an upstream feature that makes it unnecessary. Report what you found.
If you switch from reuse to new code, say which candidate you rejected and why.

## 4. Report

When every item is `completed`, state what was delivered, where it lives, how far it
was verified, and what remains unverified. Never claim a visual result you did not
observe.
