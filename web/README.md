# Live tracking page

One static page. A rider's link looks like `https://your-site/#<token>`; the page asks Supabase for that ride's position every 10 seconds.

1. Run every file in `supabase/migrations/`, including `20261229000300_live_link_expiry.sql`.
2. Copy `config.example.js` to `config.js` and fill it in. Git ignores `config.js`.
3. Put this folder on any static host with HTTPS, for example by dragging it onto [Netlify Drop](https://app.netlify.com/drop).
4. Set `EXPO_PUBLIC_LIVE_URL` to the page's address in `app/.env` and in the EAS environment, then build the app again.

The token sits after `#`, so it is never sent to the web host. The map comes from OpenStreetMap.
