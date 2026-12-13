# Archived Supabase migrations

These SQL files were moved out of the active migration directory because the
hosted database has no recorded migration history and its current schema does
not match the historical scripts. In particular, the old challenge migration
uses columns that are absent from the hosted table.

The active migration sequence now starts with
`supabase/migrations/20261213210000_remote_schema_baseline.sql`, followed by
the security hardening migration. The baseline is a schema-only snapshot for
local rebuilds; it contains no user rows.

Do not move these files back into `supabase/migrations/` or replay them against
the hosted project. The hosted migration history still needs a reviewed
baseline repair before the hardening migration can be deployed.
