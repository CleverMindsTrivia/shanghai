# Shanghai family multiplayer

The home page links to `/multiplayer.html`. Practice stays available at `/`. This release adds 2–8 human players, optional room voice, spectators, and host/recovery controls.

## Player features

- Create a private eight-character room code, share a link, and join from separate devices with distinct names. No player account is required.
- Eleven cards each; two regular decks for up to six seats and three decks for seven/eight. Seven contracts, complete contract laydown, extra cards, ace low/high without wrapping, shared extensions, buys with one penalty, seat-ordered buy priority, and Shanghai use the shared rules engine. Lowest total wins. Jokers stay disabled pending final wildcard rules/scoring.
- Each device receives only its own hand. Watch room provides public table groups, counts and scores without anyone's private cards or playing rights. Spectators do not join voice.
- Stable groups by player, all round slots reserved, large rank/run summaries, full-card inspection, and explicit confirmation before adding selected cards.
- Private staging works between turns and while paused. The entire required combination is laid at once on your turn after drawing.
- Suit/rank sorting, custom hand order with pointer/touch dragging and Alt+Arrow keyboard movement, two overlapping hand rows, fresh draw/buy markers. Dropping a card only changes its position; it never plays/discards it. Drafts, order and new-card markers survive refresh on this device.
- Background polls cannot overwrite newer moves; discard retries one safe version conflict with the same move identifier.

## Host and recovery

Menu includes Share room link, How to play, Scores, Table talk, Save my recovery code, and Leave on this device.

- Host controls dealing, pause/resume, transfer hosting and replacement devices. Pause freezes the remaining discard-claim window, blocks card moves, and leaves staging available.
- Save the private recovery code before changing devices. Restore my seat accepts it and recovers that seat's cards/scores without account signup. Treat it as a credential: it grants access to the hand. It is not included in the public room link.
- The host can replace another player's device. After confirmation the old key is revoked and the host receives a replacement code to give privately to that player. Cards, buys and score remain intact. Transfer hosting before replacing the current host's own device.
- Losing all seat/recovery codes cannot be fixed by knowing a player name. Another authenticated host can issue a replacement; if every seat credential is lost, start a new room. No email/account recovery or automatic offline-host takeover is claimed.

## Backend

The existing Supabase project can be shared with other apps; these migrations only create Shanghai objects:

1. `supabase/migrations/001_private_rooms.sql`: private authoritative game rows.
2. `supabase/migrations/002_room_voice.sql`: separate room voice signaling, cascading when an expired room is removed.
3. `supabase/migrations/003_shanghai_limits.sql`: private request counters, atomic rate-limit RPC and Shanghai-only cleanup RPC.

All three tables have RLS and deny direct `anon`/`authenticated` access. RPCs are SECURITY INVOKER, with EXECUTE granted only to `service_role`. No browser Supabase SDK/key is required. Server functions authenticate hashed private seat keys before returning a private hand. Move IDs and version-checked writes prevent duplicate moves and overwrites.

The Shanghai Netlify site needs these **Functions runtime** variables in production and Deploy Previews:

- `SUPABASE_URL`: base URL without `/rest/v1/`.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only legacy service_role key. Enter directly in Netlify; never commit or paste into chat/client config.

Database-backed request limits are 10 room creations/10 minutes per source address, 30 entry attempts/minute per source, 120 room or voice requests/minute per device/source, and a shared 1,200 requests/minute source ceiling. Raw addresses are not stored: keyed hashes identify rate-limit buckets. This reduces casual abuse, not a claim of complete DDoS protection. Move/body/signal bounds remain enforced. HTTP 429 includes Retry-After.

`netlify/functions/cleanup.mjs` is scheduled hourly on published production deploys. It deletes only expired Shanghai rooms, their voice state, and expired request counters. Previews do not run schedules automatically. Rooms expire after 24 hours; the API rejects expired rooms immediately. No unrelated application tables are modified.

## Optional room voice

Room voice is collapsible and off by default. Join/leave, mute/unmute, speaking and connection indicators, Enable sound and Test speaker are included. Microphone permission is requested only when a player taps Join voice. It stays connected between rounds; refresh requires opting in again. Leaving voice/room stops tracks and peer connections. No audio is recorded or stored by this implementation.

The function relays bounded, directed WebRTC signaling in a separate table; speech never changes the card game's version. Voice polls every 1.5 seconds while joined; signaling expires after 90 seconds and presence after 45 seconds. iOS background suspension may require rejoining. Voice generates additional Netlify/database requests.

For reliable audio across different Wi-Fi/cellular networks, configure a trusted TURN relay in the **Shanghai Netlify** Functions environment. Render configuration for Not on the List does not automatically configure Shanghai:

- `VOICE_TURN_URLS`: comma-separated `turn:`/`turns:` provider URLs.
- Prefer `VOICE_TURN_SECRET` if the relay supports coturn REST HMAC-SHA1 credentials. The function issues one-hour room/seat-scoped credentials and clients refresh them every 30 minutes. The signing secret stays server-side.
- Otherwise supply provider-issued `VOICE_TURN_USERNAME` and `VOICE_TURN_CREDENTIAL`. Relay login must reach authenticated voice participants; prefer expiring credentials over shared permanent credentials.

Redeploy after changing environment settings. A speaking indicator proves microphone input, not reception on another phone. If connected but silent, use Enable sound/Test speaker, volume and mute checks. If the peer cannot connect, check TURN and rejoin. STUN-only audio may work on some networks; no universal connectivity is claimed.

## Validation and release checklist

`npm test` runs shared rules, staging/order, room authorization/concurrency, privacy, eight-seat dealing, host controls, pause timing, recovery/replacement, spectators, rate limits and voice lifecycle tests. `npm run build` packages both entry points and family art.

Before rollout, verify live room creation, two independent seats, drawing/discarding and synchronized views, private hands, refresh recovery, pause/resume, transfer hosting and watching. Simulated tests cannot establish physical iPhone touch/audio behavior. Real two-phone audio, one phone on cellular, and relay credentials require explicit live verification.

Rollback: revert the application release. The additive tables can remain in place; do not delete game data as a UI rollback. Expired-room cleanup uses the existing 24-hour retention policy.
