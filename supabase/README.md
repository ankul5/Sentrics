# Supabase backend

`migrations/` holds the full database schema as ordered, timestamped SQL files, using the Supabase CLI's naming format.

## Set up a new project

1. In the Supabase dashboard, open **SQL Editor**.
2. Run every file in `migrations/` once, in filename order.
3. To use a real helmet, copy `seeds/helmets.example.sql` to `seeds/helmets.sql`, set its ID and pairing code, and run it.

`seeds/helmets.sql` is ignored by git. Never commit a real pairing code.

## Change the schema

Add a new file named `YYYYMMDDHHMMSS_description.sql`. Don't edit a migration that has already been run. Every new table needs Row Level Security and explicit grants.
