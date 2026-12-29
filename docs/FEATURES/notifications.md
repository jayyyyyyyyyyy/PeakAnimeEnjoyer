# Notifications

Contextual, in-app prompts that tell a member what they can do right now. They
are **derived** from season state, membership role and review status — there is
no notifications table (see [../DECISIONS.md](../DECISIONS.md)).

**Status:** implemented. Computed in `lib/notifications/build-notifications.ts`,
returned by `getClubContext` as `appNotifications`.

## Events

| Type | When it shows | To whom |
| --- | --- | --- |
| `SEASON_STARTED` | Season is `ACTIVE` | All members |
| `REVIEW_AVAILABLE` | Season is `REVIEW` and the member hasn't reviewed yet | The member |
| `REVEAL_READY` | Every participating (not skipped) member has submitted a review | The owner |

Each notification carries a `title`, `body`, `actionLabel` and a `priority`
(`info | warning | success`) for styling.

## Push notifications

Members turn them on per device in `/settings`. iPhones allow it only from the
installed app (iOS 16.4+).

| Event | When | To whom |
| --- | --- | --- |
| `PROPOSAL`, `INTEREST_VOTING`, `ACTIVE`, `REVIEW` | The phase opens | Members taking part in it |
| `FINISHED` | Reviews are revealed | All members |
| `PROPOSAL_READY`, `ACTIVE_READY`, `REVIEW_READY` | Everyone has done their part | The owner |

- Whoever causes an event is not notified. Texts never reveal proposals.
- Actions call `notifySeason` (`lib/push/server.ts`) inside `after()`. The SQL
  function `claim_season_pushes` works out what is new and records it, so each
  event is announced once per season even after repeated requests.
- Texts and accepted push services: `lib/push/rules.mjs`. Devices the push
  service no longer knows are deleted; signing out removes the device.
- Without the VAPID keys (see `../DEVELOPMENT.md`) the feature is hidden.

## Future

A persistent notification centre with read/unread state, plus email and
Discord delivery, and deadline reminders driven by `seasons.deadline`.
