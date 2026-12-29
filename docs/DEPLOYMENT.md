# Going online

## Hosting

Set the Supabase and VAPID variables of `docs/DEVELOPMENT.md` in the hosting provider.
`SUPABASE_SERVICE_ROLE_KEY` is a secret: never give it a `NEXT_PUBLIC_` prefix.
Apply pending migrations with `npx supabase db push` before deploying code that
needs them.

## Supabase dashboard (Authentication)

**Status (2026-12-29):** the site is online and step 1 is done. Steps 2-5 are the
next thing to do: until then password reset emails are not reliable and signups
are not confirmed.

Do these in order. Turning on email confirmation without a working email sender
locks new users out.

1. **URL Configuration:** Site URL = the public address; add
   `https://<your-domain>/**` to the Redirect URLs.
2. **SMTP:** configure your own sender. The built-in one is only for testing.
3. **Email templates:** paste `supabase/templates/confirmation.html` into
   "Confirm signup" and `supabase/templates/recovery.html` into "Reset
   password". With the default templates the links work only in the browser that
   asked for the email.
4. **Passwords:** minimum 8 characters, letters and digits (same rule as
   `lib/auth/rules.mjs` and `supabase/config.jsonc`).
5. **Confirm email:** turn it on last, then try a signup and a password reset
   with a real address.
