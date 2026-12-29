# Contributing

1. Create a branch from `main`, such as `feat/trip-export` or `fix/ble-reconnect`.
2. Make one focused change.
3. Run the checks for the part you changed:
   - **App:** `npm run typecheck` in `app/`
   - **Firmware:** `.\flash.ps1 -CompileOnly` in `firmware/` (Windows)
4. Open a pull request and complete the template.

Use [Conventional Commits](https://www.conventionalcommits.org), for example `fix(app): keep the SOS countdown running when the screen locks`.

## Rules for safety code

- Test changes to SOS, crash detection, SMS, calls or background work on a real phone, and say which one in the pull request.
- Use a number whose owner has agreed to receive test messages.
- Keep the Bluetooth contract the same in `app/device/types.ts` and `firmware/Sentrics_Helmet/link.h`.

## Secrets

Never commit `.env`, `secrets.h`, `helmets.sql`, signing keys or real phone numbers. Only the matching example files belong in git.
