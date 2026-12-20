---
name: daniel-fastcheck-converge
description: Run /daniel-fastcheck, then rerun it in a subagent on every unconfirmed fact or unchecked gap, round after round, until all of them are confirmed or refuted. Use when the user invokes /daniel-fastcheck-converge, or asks to fastcheck until everything is confirmed.
---

# /daniel-fastcheck-converge

Input: the subject, as for `/daniel-fastcheck`. Optional `calls=<N>` passes
through to each fastcheck run. Optional `rounds=<N>` caps the rounds. The
default is 4.

## Ledger

Keep one ledger across all rounds. Each item is a fact or a check, with its
evidence (file:line or source), the agents that back it, and a status:

- **confirmed**: 2 or more agents back it with evidence, counted across all
  rounds.
- **refuted**: an agent shows evidence that it is false, and no agent with
  evidence backs it.
- **open**: all else. A fact only 1 agent found, a fact the agents disagree
  on, a fact with no file:line, and each item in "what the agents did not get
  to".

## Steps

1. **Round 1.** Run `/daniel-fastcheck` on the subject. Put every fact and
   every gap from its report in the ledger. Done when each item has a status.
2. **Next round.** If the ledger has open items, spawn one subagent (Agent
   tool, `subagent_type: "general-purpose"`). It does not see this
   conversation, so its prompt names the subject, the round number and any
   `calls=<N>`, lists the open items with their evidence so far, and says:
   "Run `/daniel-fastcheck` on these items only. Write the angles so each item
   is checked, and at least one angle tries to prove each item wrong. Return,
   per item, the agents that back it or refute it, with file:line. Run one
   round only." Wait for the subagent's report, then update the ledger. Add
   new facts the subagent found as open items. Rounds run one at a time.
3. **Repeat** step 2 until one of these is true:
   - no item is open: the ledger converged;
   - the round count reaches `rounds`;
   - a round moved no item out of open.
4. **Report.** Confirmed items first, each with its evidence and the round
   that confirmed it. Then refuted items with the evidence against them. List
   open items only when step 3 stopped on a guard, each with its reason: cap
   hit, or no progress, and why it stays open (1 agent only, agents disagree,
   no evidence found).

Only fastcheck agents settle items. Send each open item to the next round.
