# Supabase backend

`migrations/` holds the full database schema as ordered, timestamped SQL files, using the Supabase CLI's naming format.

## Set up a new project

1. In the Supabase dashboard, open **SQL Editor**.
2. Run every file in `migrations/` once, in filename order.
3. To use a real helmet, copy `seeds/helmets.example.sql` to `seeds/helmets.sql`, set its ID and pairing code, and run it.

`seeds/helmets.sql` is ignored by git. Never commit a real pairing code.

## Online assistant

`functions/sentrics` does the parts of Sentrics that need the internet. Each part needs its own key, and works without the others.

| Part | Secrets |
|---|---|
| Spoken directions | `OLA_MAPS_KEY` |
| Answers to questions | `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`, or `GROQ_API_KEY`, or both |
| Backup speech-to-text, when Android's own fails | `GROQ_API_KEY` |

1. Run `migrations/20261230000100_assistant_limits.sql`. The function refuses everything until this is done.
2. In the dashboard, open **Edge Functions**, create a function named exactly `sentrics`, paste in `functions/sentrics/index.ts` and deploy. Keep **Verify JWT** on.
3. Add the keys under **Edge Functions > Secrets**. Never put them in the app or in git.

Only signed-in riders can use it, with a daily limit for each rider and for everyone together. The limits are in the migration. To use a different AI model, set `CLOUDFLARE_MODEL` or `GROQ_MODEL`.

What leaves the phone: a question the app couldn't answer itself, with the speed, whether a ride is on and the current destination; the position and destination, for directions; and the recording, for backup speech-to-text. The contact list and phone numbers are never sent.

## Change the schema

Add a new file named `YYYYMMDDHHMMSS_description.sql`. Don't edit a migration that has already been run. Every new table needs Row Level Security and explicit grants.
