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

## Future

A persistent notification centre with read/unread state, plus push, email and
Discord delivery, and deadline reminders driven by `seasons.deadline`.
