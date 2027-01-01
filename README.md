<div align="center">
  <img src="app/assets/icon.png" width="112" alt="Sentrics app icon: a white helmet with a volt-yellow visor">
  <h1>Sentrics</h1>
  <p><strong>A smart helmet and Android app that call for help when a rider can't.</strong></p>

  [![App](https://github.com/ankul5/Sentrics/actions/workflows/app.yml/badge.svg)](https://github.com/ankul5/Sentrics/actions/workflows/app.yml)
  [![Firmware](https://github.com/ankul5/Sentrics/actions/workflows/firmware.yml/badge.svg)](https://github.com/ankul5/Sentrics/actions/workflows/firmware.yml)
</div>

Press SOS on the helmet and the phone texts your location to your emergency contacts, then calls the first one. The texts go out from your own SIM, so SOS doesn't need an internet connection.

> [!WARNING]
> Sentrics is a prototype. Don't rely on it as your only way to get help in an emergency.

## Features

- **SOS from the helmet:** a physical button starts a countdown, then sends automatic texts and places a call.
- **Crash detection:** on whenever the helmet is linked. It combines helmet impact and tilt with GPS speed, with time to cancel a false alarm.
- **Works with the phone locked:** a foreground service keeps the helmet link and countdown running.
- **Ride tracking:** live speed, map, speed-limit warnings and saved trips.
- **Live location:** a private link lets family follow a ride on a map until it ends.
- **Medical card:** blood group, allergies and an emergency contact on the lock screen, if you turn it on.
- **Community:** riders who choose to show their location see each other on a full-screen map as small bikes seen from above, in an approximate position with no personal details.
- **Sentrics assistant:** call a contact, share your location or start navigation by voice or text.
- **One helmet, one owner:** a pairing code is checked by both the backend and the helmet.

## How it works

```mermaid
flowchart LR
  subgraph Helmet
    S[Motion and temperature sensors, buttons] --> M[XIAO ESP32S3]
    M --> B[Buzzer]
  end
  M <-->|Bluetooth LE| A[Android app]
  A -->|SMS and call| C[Emergency contacts]
  A <-->|Sync when online| D[(Supabase)]
```

See [Architecture](docs/ARCHITECTURE.md) for the safety flow, Bluetooth protocol and data model.

## Repository

| Path | Contents |
|---|---|
| [`app/`](app) | Android app: React Native, Expo, TypeScript and a Kotlin native module |
| [`firmware/`](firmware) | Helmet firmware (Arduino, ESP32-S3) and [wiring guide](firmware/WIRING.md) |
| [`web/`](web) | Live tracking page that contacts open from a shared link |
| [`supabase/`](supabase) | Database schema, access rules and helmet registration |
| [`docs/`](docs) | Architecture, roadmap and product specification |

## Getting started

You need Node.js 22, a [Supabase](https://supabase.com) project and an Android phone.

1. **Set up the database:** follow [`supabase/README.md`](supabase/README.md).
2. **Configure the app:**
   ```sh
   cd app
   npm ci
   cp .env.example .env   # then fill in your values
   ```
3. **Start it:** run `npm start` and open it in Expo Go. A simulated helmet is built in, so you don't need the hardware.

Expo Go can't send automatic texts, place direct calls or use Bluetooth. For those, build the APK.

### Build the APK

Cloud builds read their settings from [EAS environment variables](https://docs.expo.dev/eas/environment-variables/). To build under your own Expo account, first change `owner` and `extra.eas.projectId` in `app/app.json`.

```sh
cd app
npx eas-cli env:push preview --path .env   # once, and whenever .env changes
npm run build:apk
```

### Build the helmet

Follow the [wiring and bring-up guide](firmware/WIRING.md).

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).
