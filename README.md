# Sentrics

A smart-helmet device with an Android companion app. Pressing SOS on the helmet makes the phone text the rider's location to their emergency contacts from their own SIM, then call the first contact.

| Folder | What's inside |
|---|---|
| `app/` | Android app (React Native + Expo) |
| `firmware/` | Helmet firmware for the Seeed XIAO ESP32S3. See [firmware/README.md](firmware/README.md) and [WIRING.md](firmware/WIRING.md) |
| `supabase/` | Database migrations; run them in number order |
| `docs/` | Product spec and implementation plan |

## Run the app

1. Copy `app/.env.example` to `app/.env` and fill in the values.
2. In `app/`, run `npm install`, then `npm start`.
3. SMS, calls and Bluetooth need the APK: `npm run build:apk`.

Current status: [PROGRESS.md](PROGRESS.md)
