# Changelog

Notable changes are recorded here, following [Keep a Changelog](https://keepachangelog.com).

## [Unreleased]

### Added
- Android app with SOS, crash and speed alerts, saved trips and a simulated helmet
- Helmet firmware with Bluetooth pairing
- Supabase schema with per-user access rules
- Automated app and firmware checks
- Crash and speed alerts work whenever the helmet is linked, without starting a ride, with a "Not riding" button for cars and buses
- Community tab: nearby riders as small bikes on a full-screen map, only while "Show my location" is on
- Optional medical card on the lock screen
- Hands-free commands with the phone locked: double-press Cancel on the helmet and speak through Bluetooth earbuds to call, share your location, or hear your speed and helmet battery
- Sentrics asks back when it isn't sure who you meant, and understands Hindi
- A 10-second test for voice commands with the phone locked
- Spoken directions with the phone locked, including the nearest petrol pump, a new route after a missed turn, and the next turn on the Ride tab
- Answers to general questions from a free AI service, with a daily limit
- Live location link for a ride, with a tracking page in `web/`

### Changed
- Buttons, menu and tabs no longer vibrate

### Fixed
- "Help me find a petrol pump" started an SOS, and questions containing "helmet" or "speed" were answered with your own readings
- Spoken replies always used the phone's default voice instead of the chosen language
- Crashes were missed when Bluetooth broke on impact: the helmet now resends events with their age, and the app checks the speed at the time of the hit
- Helmet: a pothole could hide a harder crash right after it, and a run of bumps could push out a saved SOS
- A Bluetooth drop while linking was treated as a wrong pairing code

### Security
- Moved keys and pairing codes out of source files
