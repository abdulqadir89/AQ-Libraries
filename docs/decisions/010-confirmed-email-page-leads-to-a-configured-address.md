# 010. The confirmed-email page leads to a configured address

Status: Accepted
Date: 2026-12-06

## Context
After registering, a person confirms their email from a link in a message. That page offered "Sign in" to the identity site's own sign-in page, and signing in there ended on the identity site's app chooser, not in the app the person started from. An app that sends people to sign up (a "Get started" button) wants them back in the app. The link also had a doubled slash when the issuer setting ended with "/".

## Options considered
1. **Carry the original sign-in request (return address) through the email link and continue it after confirming**: the request's state and PKCE secret live in the app's browser session, and the link is often opened in another browser or the mail app's viewer, where continuing fails with a state error.
2. **Hard-code the app's address in the library**: the library must not know any app.
3. **A `PostVerificationUrl` setting that the app configures per environment (chosen)**: the page's button leads there; the app starts a fresh sign-in.

## Decision
`AqIdentityOptions.PostVerificationUrl` (absolute http(s) address or a site path, validated at startup). Empty keeps the identity site's sign-in page, so existing apps do not change. The verification link trims the issuer's trailing slash.

## Why
A fresh sign-in from the app works in any browser and needs no secret in the link. The address is configuration, so each app and environment sets its own.

## Consequences
An app that wants people back in the app sets the option (for example its dashboard address, which signs the person in because it is protected). The confirmed page is no longer a dead end on the identity site for such apps.
