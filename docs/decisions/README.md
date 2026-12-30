# Decisions (ADRs)

One file per decision that was not obvious, or that changed course: `NNN-short-title.md` (three digits, next free number).
Rules for when to write one: root `CLAUDE.md`, section "Documentation".

```markdown
# NNN. Title

Status: Accepted | Superseded by NNN | Rejected
Date: YYYY-MM-DD

## Context
What problem, what constraints.

## Options considered
1. Option: pros / cons
2. Option: pros / cons

## Decision
What we chose.

## Why
The reasons that decided it. For a Rejected or reverted approach: what was tried and why it did not work.

## Consequences
What gets easier, what gets harder, what to watch. For a library: what a consuming app has to change.
```

Reference an ADR from code with a one-line comment at the site: `// ADR-NNN: why X, not Y`.

## Index
- [001 Version groups replace data-copy versioning](001-version-groups-replace-data-copy-versioning.md) - accepted
- [004 Grid and select types accept what the applications pass](004-grid-types-accept-what-apps-use.md) - accepted
- [007 Comment depth is configurable; review comments carry resolve and votes](007-comment-depth-resolve-and-votes.md) - accepted
- [009 A column filter handles its own click-outside](009-column-filter-handles-its-own-click-outside.md) - accepted
- [010 The confirmed-email page leads to a configured address](010-confirmed-email-page-leads-to-a-configured-address.md) - accepted
- [011 Google sign-in keeps the return address, and leads to the app without one](011-google-sign-in-keeps-the-return-address.md) - accepted
