# UI Refresh Polish Round 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development.

**Goal:** Apply the owner's third feedback round, as one task.

## Owner feedback (2026-12-11, round 3)

1. On desktop the logo shows twice: once in the sidebar and again in the
   header. Phone is fine.
2. On desktop the top bar on Home is slightly taller, because of the
   refresh button.
3. In Home › Now playing on desktop, stream details are still cut off with
   "…". Wrapping onto several lines is fine there too.
4. The stack plan sheet on phone needs a close button ("X"). Tapping
   outside isn't obvious to everyone.
5. In Settings › Stack › Instances the Off/On toggles aren't consistent.
   Off should always be on the left and On on the right.

## Task 1

**Files:** `web/src/components/Shell.jsx`, `web/src/pages/Home.jsx`,
`web/src/components/Sheet.jsx`, plus wherever the inconsistent toggles live
(see point 5).

- **Point 1:** the desktop header shows no `LogoMark`, because the sidebar
  has it. The phone top bar keeps it.
- **Point 2:** the desktop header has a fixed height on every page. Size the
  refresh button and other actions so they fit inside it without growing it.
- **Point 3:** in the desktop now-playing table, the title, tech details,
  failover note and EPG id wrap. No `truncate`.
- **Point 4:** `Sheet` gets a visible close button (X icon, `aria-label`
  from an existing "close" key such as `common.close`) in its header, on
  every sheet and dialog. It calls `onClose`. Backdrop click and Escape
  keep working.
- **Point 5:** find every on/off or yes/no switch in Settings › Stack ›
  Instances (instance cards, the add/edit instance form, SchemaForm boolean
  fields, InstancesTab). Make them all use the shared `OnOffToggle` from
  `common.jsx`, or at least the same order: Off on the left, On on the
  right. Look at the rendered UI, not just the code.

**Checks:**
- Run `npm test` and `npm run build`.
- Load the built app with mocked API at 390 and 1440 px: `/`, `/settings/stack`
  with an instance edit form open, and the plan sheet open on phone. Confirm
  there are no page errors and look at the result.
