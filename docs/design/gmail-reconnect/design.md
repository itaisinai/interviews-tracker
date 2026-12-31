# Gmail reconnect

Status: first version implemented. It differs from this proposal in three ways:

- Success keeps the "Gmail connected" modal instead of a 4-second confirmation.
- The unsaved-input question also covers the Connect buttons on Settings and New Opportunity, so it says "Continue to Google?". Only New Opportunity reports unsaved input so far.
- An inconclusive check is retried after 5 minutes instead of an hour.

Design record: Task `gmail-reconnect-design-1`, source `df150e2`.
Mockup: [mockup.html](mockup.html) (disposable, not interactive).

## Decision

Show nothing while Gmail is healthy. When a saved connection has expired (`configured && needsReconnect`), show one action in the app shell:

| Width | Placement |
| --- | --- |
| 768px and up | Labelled warning button **Reconnect Gmail** with the `link_off` icon, first item in the header actions, before the theme toggle. Same with the sidebar open or collapsed. |
| Below 768px | Full-width strip as a second header row: `link_off` icon, **Gmail is disconnected**, button **Reconnect**. Sticky with the header, above breadcrumbs. |

One click goes to Google in the same tab and returns to the current path and query. Not dismissible: it goes away when Gmail is reconnected or disconnected.

This answers "an icon in the menu": yes to an icon, but with words, and in the header rather than the menu.

### Why, and what was rejected

- **Icon-only header button on mobile (earlier draft).** Rendered at 375px, it truncates the app name to "Interview T..." ([draft-mobile-icon.png](draft-mobile-icon.png)). An unlabelled mail or link icon beside the bell also does not say what is wrong.
- **Sidebar or "more" menu item.** A collapsed sidebar reduces it to an icon. On mobile it sits behind the menu button, so the problem stays invisible.
- **Always-visible Gmail status icon.** Permanent noise for a state that needs no action.
- **Banner at every width.** `docs/ux-patterns.md` suggests a banner for this case. The mobile strip follows it. On desktop the header has room, so the button costs no vertical space.
- **Modal on app open.** Interrupts work that may not involve Gmail.

Cost of the mobile strip: about 57px of sticky height while disconnected (header 65px to 122px).

Revisit if a second integration needs the same slot (make it one "needs attention" control), or if reconnects turn out to be very rare or very frequent.

## Detecting a dead connection

The button is only as good as the flag. `getGmailStatus` returns the saved `needsReconnect`, which changes only when a Gmail call fails.

- In the status service: if a connection exists, is not flagged, and was not verified in the last hour, call `getAccessTokenForEmail` with a short timeout (about 3s), then re-read the row.
- Only `invalid_grant` sets the flag (already true). Swallow network errors, timeouts, other Google errors and decrypt errors. Status must still answer.
- An in-memory "last verified" time is enough; no schema change. A restart only causes an extra check.
- App shell reads the existing `["gmail-status"]` query with `refetchOnWindowFocus: true` (the app default is `false`).
- Any API error with code `GMAIL_RECONNECT_REQUIRED` invalidates that query.

## States

| State | Header button (768px up) | Mobile strip | Other |
| --- | --- | --- | --- |
| Healthy, never connected, disconnected on purpose, not configured, status loading or failed | hidden | hidden | |
| Needs reconnect | **Reconnect Gmail** | **Gmail is disconnected** / **Reconnect** | |
| Opening Google | disabled, spinner, **Opening Google…** | **Opening…** | |
| Could not start | back to idle | back to idle | Modal (below) |
| Back via browser Back | back to idle | back to idle | Reset the pending state on `pageshow` with `persisted`, otherwise a restored page can keep spinning |
| Completing after return | disabled, spinner, **Connecting…** | same | Today nothing is shown during this step |
| Cancelled or failed | idle | idle | Modal (below) |
| Success | **Gmail connected** for about 4s, then hidden | same words | Replaces the success modal |

Success also shows **Gmail connected** after a first-time connect from Settings or the new-opportunity form, so `GmailConnectReturn` needs no success modal at all. If that transient state is not worth building, keeping today's success modal is acceptable.

### Modals (existing `Modal`, size `sm`, in `GmailConnectReturn`)

| Case | Title | Body | Buttons |
| --- | --- | --- | --- |
| Could not start | Couldn't open Google | Nothing changed. Check your internet connection and try again. | Close / Try again |
| `access_denied` | Gmail wasn't connected | Gmail access wasn't granted. Interview emails can't be imported until you connect. | Not now / Try again |
| Other failure | Gmail wasn't connected | the server's message | Not now / Try again |

**Try again** requests a new Google URL (the code is single-use and the state expires after 10 minutes), with `returnTo` set to the current page. Keep a modal here: the person just asked for something and it did not happen.

## Unsaved input

The redirect unloads the page. Before redirecting from the header or strip, if the current page reports unsaved input:

`window.confirm("Reconnect Gmail? This page will close for Google sign-in, and anything you haven't saved will be lost.")`

Cancel leaves everything as it was. No prompt when nothing is unsaved.

- There is no dirty-state tracking today. Add a very small registry (`useUnsavedInput(isDirty)`), adopted first by `/opportunities/new` (pasted text, LinkedIn URL, review fields). Audit inline editors and the assistant chat during implementation.
- `window.confirm` matches the existing Disconnect and delete confirmations.
- Modals and drawers cover the header, so their input is not reachable by this button. The Reconnect buttons inside Gmail import still redirect without warning; unchanged here.
- Rejected for now: Google in a new tab. It keeps input, but adds popup blocking, a second app instance and cross-tab refresh.

## Components and tokens

- `Button`: add a `warning` variant: background `--color-warning-background`, text `--color-warning-text`, border warning text at 45%. No new tokens. `danger` is for destructive actions, so do not reuse it. Add a story.
- `WorkspaceShell`: add one optional slot for the strip below the header row, hidden at `md` and up. The strip is a small design-system piece (app code cannot add classes).
- One app component, for example `GmailReconnectControl`, owns visibility, the connect mutation and both presentations. It shares the completing and success state with `GmailConnectReturn` (a mutation key is enough).
- The disabled spinner states use `Button`'s existing 50% opacity and look faint in the renders. They are brief; left as is.
- `link_off`, `check_circle`: already mapped in `MaterialIcon`.

Calculated contrast for warning text on its background: 5.6:1 light, 7.4:1 dark. The light border against the header is about 2.0:1; the label, icon and fill identify the control, not the border alone.

## Accessibility

- Visible words plus icon; colour is never the only signal.
- Accessible name **Reconnect Gmail** at both widths (mobile shows "Reconnect").
- Native button. Desktop tab order: sidebar toggle, search, Reconnect Gmail, theme, notifications. Mobile: menu, theme, notifications, Reconnect. Only one of the two is displayed at a time.
- A polite live region that is always mounted announces "Gmail is disconnected" and "Gmail connected". The button does not take focus when it appears.
- Touch height 44px on mobile, 40px on desktop.
- Closing a modal returns focus to the Reconnect control when it exists. The current `Modal` focuses Close first.

## Related fixes found while reading the code

1. `createGmailAuthUrl` sets `login_hint` to the sign-in email. For a reconnect it should use the saved `googleEmail`, or a different Gmail account can be preselected and silently replace the old one.
2. The Settings card shows **Disconnect** only when `connected`, so an expired connection cannot be removed, and the new warning could not be silenced. Show it when `needsReconnect` too.

## Acceptance checks

1. Healthy and never-connected accounts: header and mobile layout are identical to today.
2. With `needsReconnect`, the control appears on every workspace page at 1280, 768, 375 and 320px, sidebar open and collapsed, light and dark, with no horizontal scroll. The app name is not truncated at 375px.
3. A revoked token is flagged after app open or window focus, without using Gmail first.
4. A network failure during verification does not show the control.
5. One activation reaches Google; approving returns to the same path and query and shows **Gmail connected**.
6. Cancelling at Google shows the cancel modal and the control remains. Browser Back from Google leaves a usable button.
7. A failed connect request shows **Couldn't open Google**.
8. With unsaved text on `/opportunities/new`, Cancel in the confirmation keeps the text and does not navigate.
9. Keyboard only: reach, activate and dismiss modals; focus stays visible.

## Open questions

- **How often does it disconnect?** If about weekly, check the Google Cloud OAuth consent screen. An external app in "Testing" status gets refresh tokens that expire after 7 days, and changing that would remove the cause. Not checked here; verify against Google's current rules.
- Is the automatic check (at most hourly) acceptable, given that it calls Google without a user action?
- Is the success confirmation wanted, or keep the modal?

## Evidence

Rendered with headless Chromium from a scratch build of the real `AppLayout`, design system and tokens, with stubbed data. The control, strip and warning style are prototype overlays, not application code. Web fonts were blocked, so a system fallback font was used; recheck widths with Inter.

Seen at 1280, 1024, 768, 375 and 320px; dark at 1280 and 375. Tab order was checked in the prototype at 1280 and 375. Not exercised: the real OAuth round trip, `window.confirm`, pages with breadcrumbs, live-region output, screen readers, real devices.

At 320px the app name and bottom-navigation labels already collide or truncate today.
