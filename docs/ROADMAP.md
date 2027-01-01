# Roadmap

"Built" means the code is written. Items that still need a test on a real phone or helmet are listed under [Test](#test).

## Built
- [x] Android app with a simulated helmet
- [x] SOS, crash and speed alerts
- [x] Background operation with the phone locked
- [x] Saved trips and offline storage
- [x] Helmet firmware and owner-only pairing
- [x] Crash and speed alerts without starting a ride
- [x] Medical card on the lock screen, off by default
- [x] Community tab with nearby riders, hidden by default
- [x] Assistant commands with the app open: call, share location, navigate, speed, helmet status, SOS and cancel
- [x] The same commands hands-free with the phone locked: double-press on the helmet, Bluetooth earbuds, English and Hindi

## Next

### 1 and 2. Hands-free commands (code written, needs phone tests)
- [x] Microphone access that stays available after the phone locks
- [x] Listening through Bluetooth earbuds, with a tone when ready
- [x] Call a contact or share location without touching the phone
- [x] Choose between matching contacts by voice
- [x] Spoken replies, with a record in the app
- [x] Hindi, and more natural phrasing
- [x] A delayed test button to check it on a locked phone
- [ ] Add the Groq key for backup speech-to-text, if the phone tests show it is needed

### 3. Spoken directions (code written, needs a key and road tests)
- [x] Turn-by-turn guidance through the earbuds, using Ola Maps
- [x] Nearby places, such as the closest petrol pump
- [x] A new route after a missed turn
- [x] Google Maps still opens when the app is on screen
- [ ] Check it against real Ola Maps answers, then on 5–10 known trips

### 4. Cloud-backed assistant (code written, needs keys)
- [x] Answers to general questions through a Supabase Edge Function
- [x] Cloudflare Workers AI, with Groq as backup
- [x] A daily limit per rider

### 5. Crash sensor health
- [ ] Warn in the app when the helmet's motion sensor is missing or stops working

### 6. Speaker and mic in the helmet
- [ ] A Bluetooth headset fitted in the helmet, so voice and calls work without earbuds
- [ ] The app prefers earbuds or headphones, then the helmet, then the phone itself
- [ ] A message in the app that recommends earbuds or headphones for the best sound
- [ ] One case and one battery for the audio parts and the safety electronics
- [ ] An early low-battery warning, because the shared battery also powers helmet SOS

SOS will not depend on any of the online services above.

## Test
- [ ] Hands-free commands on a locked phone, with and without earbuds
- [ ] SMS, calls and background SOS on a phone with the current build
- [ ] Medical card on the lock screen, and Community with two phones
- [ ] Assemble the helmet and test it with the app
- [ ] Calibrate crash detection on the finished helmet

## Later
- [ ] "Hey Sentrics" wake word on the helmet
- [ ] Live tracking link for contacts (built; the page still needs hosting)

## Known limits
- The app must stay open in the background. Swiping it away stops helmet SOS and crash detection.
- Until step 6, hands-free voice and calls need Bluetooth earbuds or a headset, because the helmet has no speaker.
- Directions, general questions and the backup speech-to-text will need an internet connection.
