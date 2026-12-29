# Architecture

Sentrics has three parts: helmet firmware, an Android app and a Supabase backend. The phone makes the safety decisions, and the SOS path doesn't depend on the backend.

## Safety flow

```mermaid
sequenceDiagram
  participant H as Helmet
  participant P as Phone
  participant C as Contacts
  H->>P: SOS, IMPACT or FLIP
  P->>P: Check speed (crash events only)
  P->>H: Sound the alarm
  P->>P: Countdown: 5 s for SOS, 15 s for a crash
  alt Cancelled on the phone or helmet
    P->>H: Stop the alarm
  else Countdown ends
    P->>C: SMS with location, sent to everyone
    P->>C: Call the first contact
  end
```

- **Crash detection** needs an active ride. It combines an impact or flip with speed: moving above 15 km/h before, below 5 km/h after.
- **No phone connected:** the helmet sounds its own alarm and replays the event if the phone reconnects within two minutes.
- **Offline:** contacts and profile are cached on the phone.

## App

| Folder | Responsibility |
|---|---|
| `app/app/` | Screens and navigation (Expo Router) |
| `app/safety/` | Countdown, crash and speed logic |
| `app/device/` | Bluetooth link, pairing and the simulated helmet |
| `app/data/` | Profile, contacts and trips, with offline storage |
| `app/lib/` | Alerts, location, background work and Supabase client |
| `app/modules/sentrics-native/` | Kotlin: SMS, calls and the foreground service |
| `app/components/`, `app/theme/` | Shared UI and design tokens |

## Bluetooth protocol

One BLE service carries short ASCII messages. The UUIDs are defined in `app/device/types.ts` and `firmware/Sentrics_Helmet/link.h`; **the two files must match**.

| Characteristic | Direction | Example |
|---|---|---|
| Info | Phone reads | `id=SX-0001,fw=1.0.0,n=<nonce>` |
| Telemetry | Helmet notifies, 5 Hz | `battery,temperature,tilt,peak g` |
| Event | Helmet notifies | `SOS`, `CANCEL`, `AI`, `IMPACT:6.2`, `FLIP` |
| Command | Phone writes | `AUTH:<proof>`, `ALARM:1`, `BEEP:3`, `LISTEN:1` |

### Pairing

1. The backend's `claim_device` function checks the helmet ID and pairing code, and allows one owner per helmet.
2. On each connection the helmet issues a new nonce. The phone replies with the first 16 hex characters of an HMAC-SHA256 keyed with the pairing code.
3. The helmet disconnects phones that can't prove the code. The code itself is never sent over Bluetooth.

## Data

Row Level Security limits each account to its own rows. Helmets are claimed only through `claim_device`, and clients can't read pairing codes. Live location is readable only with its share token, while sharing is on.
