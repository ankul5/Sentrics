<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.svg">
    <img alt="Sentrics: a smart helmet that calls for help when a rider can't" src="docs/images/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  A helmet add-on and Android app for motorcycle riders. Press SOS, or crash, and the phone <b>texts your location to your emergency contacts and calls the first one</b>, from your own SIM and without internet.
</p>

<p align="center">
  <a href="firmware"><img alt="helmet: ESP32-S3" src="https://img.shields.io/badge/helmet-ESP32--S3-b5d60f?style=flat-square&labelColor=15171a&logo=espressif&logoColor=white"></a>
  <a href="app"><img alt="app: React Native" src="https://img.shields.io/badge/app-React%20Native-b5d60f?style=flat-square&labelColor=15171a&logo=react&logoColor=white"></a>
  <a href="supabase"><img alt="backend: Supabase" src="https://img.shields.io/badge/backend-Supabase-b5d60f?style=flat-square&labelColor=15171a&logo=supabase&logoColor=white"></a>
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-b5d60f?style=flat-square&labelColor=15171a"></a>
  <a href="https://github.com/ankul5/Sentrics/actions/workflows/app.yml"><img alt="app build status" src="https://img.shields.io/github/actions/workflow/status/ankul5/Sentrics/app.yml?style=flat-square&label=app&labelColor=15171a"></a>
  <a href="https://github.com/ankul5/Sentrics/actions/workflows/firmware.yml"><img alt="firmware build status" src="https://img.shields.io/github/actions/workflow/status/ankul5/Sentrics/firmware.yml?style=flat-square&label=firmware&labelColor=15171a"></a>
</p>

<p align="center">
  <a href="#features"><b>Features</b></a> &nbsp;·&nbsp;
  <a href="#how-it-works"><b>How it works</b></a> &nbsp;·&nbsp;
  <a href="#hardware"><b>Hardware</b></a> &nbsp;·&nbsp;
  <a href="#quick-start"><b>Setup</b></a>
</p>

> [!WARNING]
> Sentrics is a prototype. Don't rely on it as your only way to get help in an emergency.

## Features

**Safety**

- **SOS button on the helmet.** Hold it for 1.5 seconds. After a 5-second countdown, every contact gets a text with your location, and the first one gets a call.
- **Crash detection.** An impact or flip counts only if you were moving above 15 km/h and then stopped. You get 15 seconds to cancel a false alarm.
- **Works without the phone.** If Bluetooth is off, the helmet sounds its own alarm. If the phone is back within two minutes, it receives the saved SOS.
- **Medical card.** Blood group, allergies and an emergency contact on the lock screen, if you turn it on.

**On the road**

- **Hands-free assistant.** Double-press a helmet button and speak through your earbuds, in English or Hindi: call someone, share your location, or ask your speed.
- **Spoken directions** with the phone locked, including the nearest petrol pump.
- **Trips and speed alerts.** Live speed, a map and saved rides.
- **Live location link** that family can open in a browser until the ride ends.
- **Community map** of nearby riders. It's off by default and shows approximate positions only.

**Privacy**

- **One helmet, one owner.** The backend and the helmet both check a pairing code, and the code itself is never sent over Bluetooth.
- **Your data stays yours.** Database rules limit every account to its own rows.

## How it works

```mermaid
flowchart LR
  subgraph Helmet
    S["Crash sensor<br/>SOS and Cancel buttons"] --> M["XIAO ESP32-S3"]
    M --> B["Buzzer"]
  end
  M <-->|Bluetooth LE| A["Android app"]
  A -->|SMS and call| C["Emergency contacts"]
  A <-->|when online| D[("Supabase")]
  D <--> X["Directions and<br/>AI answers"]
```

The phone makes the safety decisions, and **SOS never depends on the backend**. Read [Architecture](docs/ARCHITECTURE.md) for the safety flow, the Bluetooth protocol and the data model.

## Hardware

| Part | Job | XIAO pins |
|---|---|---|
| Seeed XIAO ESP32S3 | Brain, Bluetooth and battery charging | |
| MPU6050 | Impact and flip detection | D4 (SDA), D5 (SCL) |
| SOS button | Calls for help, wakes the helmet | D1 |
| Cancel button | Stops an alarm, starts the assistant | D2 |
| Active buzzer and NPN transistor | Alarm | D3 |
| 3.7 V LiPo, 500 mAh | Power | BAT+ and BAT− |
| Two 100 kΩ resistors | Battery level | D0 |

<p align="center">
  <img src="firmware/docs/perfboard-top.png" alt="Perfboard plan: where the XIAO, crash sensor, buttons, buzzer and resistors go" width="49%">
  <img src="firmware/docs/perfboard-bottom.png" alt="Underside of the perfboard: 21 numbered wires" width="49%">
</p>

The [wiring guide](firmware/WIRING.md) goes step by step, from the breadboard to this perfboard, with a test after every part.

## Quick start

You don't need the helmet to try the app, because a simulated one is built in. You need Node.js 22, a [Supabase](https://supabase.com) project and an Android phone.

```sh
git clone https://github.com/ankul5/Sentrics.git
cd Sentrics/app
npm ci
cp .env.example .env   # then fill in your values
npm start              # open it in Expo Go
```

Set up the database first with [`supabase/README.md`](supabase/README.md).

<details>
<summary><b>Build the full Android app</b></summary>

Expo Go can't send automatic texts, place calls or use Bluetooth. For those, build the APK. To use your own Expo account, first change `owner` and `extra.eas.projectId` in `app/app.json`.

```sh
cd app
npx eas-cli env:push preview --path .env   # once, and whenever .env changes
npm run build:apk
```

</details>

<details>
<summary><b>Flash the helmet</b></summary>

1. Copy `firmware/Sentrics_Helmet/secrets.example.h` to `secrets.h` and set the helmet ID and pairing code.
2. Plug in the board and run this in PowerShell:

```powershell
cd firmware
powershell -ExecutionPolicy Bypass -File .\flash.ps1
```

Then follow the [wiring guide](firmware/WIRING.md).

</details>

## Project structure

| Folder | Contents |
|---|---|
| [`app/`](app) | Android app: React Native, TypeScript and a Kotlin native module |
| [`firmware/`](firmware) | Helmet firmware (Arduino) and the wiring guide |
| [`supabase/`](supabase) | Database, access rules and the assistant function |
| [`web/`](web) | Live tracking page that contacts open from a link |
| [`docs/`](docs) | Architecture and roadmap |

## Status

**Prototype, in active development.** The app runs on a phone and the firmware compiles. The helmet is being assembled, and crash detection still has to be calibrated on the finished one. The [roadmap](docs/ROADMAP.md) lists what's built and what still needs testing.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

Released under the [MIT License](LICENSE).
