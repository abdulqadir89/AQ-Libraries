# 011. Google sign-in keeps the return address, and leads to the app without one

Status: Accepted
Date: 2026-12-30

## Context
The "Continue with Google" button on the sign-in page dropped the return address, so a person who signed up with Google ended on the identity site's app chooser. The app never received the sign-in and never created its own record of the person.

## Options considered
1. **Only pass the return address from the button**: any other way of losing it still strands the person on the identity site.
2. **Also send a Google sign-in without a return address to the app (chosen)**, using the existing `PostVerificationUrl` setting (ADR-010).

## Decision
The button and the refused-attempt redirects carry the return address. A Google sign-in with none leads to `PostVerificationUrl`, or to the app chooser when the setting is empty. Password sign-in is unchanged.

## Why
A person who signed up to use an app should reach the app. Apps that do not set the option behave as before.

## Consequences
Where the option is set, someone who opens the identity site directly and signs in with Google lands in the app; the app chooser stays reachable by its address.
