# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Members of the Nightwolf community who want to track their personal `!fish` and `!pack` cooldowns while watching the Twitch stream.

## Product Purpose

Absolutely Necessary Nightwolf Tracker (ANNT) provides a personal overview of observed chat-game cooldowns, results, and activity during the stream.

## Positioning

ANNT observes Twitch chat without requiring a login or sending commands. It tracks only information supported by observed chat messages rather than claiming to know the user's account state.

## Operating Context

The user enters a Twitch username and keeps the page open to observe activity in the `nightwolf_ger` channel. Demo mode simulates chat activity without replacing saved live data. Sound and desktop notifications are opt-in; desktop notifications require browser permission and a secure context.

## Capabilities and Constraints

- Track observed `!fish` and `!pack` cooldowns, the latest catch and card, observed activity counts, and Nightcoins awarded in observed replies. Nightcoins are not an account balance.
- Show connection and queue state, manual timer resets, settings, and links to the user's fishing and card collections.
- Store the username, observations, counts, and notification preferences locally in the browser.
- Never collect Twitch credentials or send chat messages.
- Treat unknown cooldowns as unknown, not ready. Saved cooldowns after disconnect or reload are uncertain estimates until confirmed by a new matching bot reply; elapsed uncertain estimates do not establish readiness or trigger alerts.
- Attribute actionless bot replies only when the pending command is unambiguous. Do not assume hype resets or unverified fish-trash cooldown behavior.
- Twitch anonymous IRC availability and bot message formats may change. Messages missed while disconnected cannot be recovered.

## Brand Commitments

The product name is Absolutely Necessary Nightwolf Tracker (ANNT). User-facing text is German; source code and documentation are English. The interface should be as simple as possible and prioritize the two timers.

## Evidence on Hand

- `README.md` documents behavior, operation, deployment, and limitations.
- `src/core/tracker.ts` and `src/stores/tracker.ts` implement chat parsing and tracker state.
- `src/App.vue` and `src/style.css` contain the existing dashboard.
- `tests/` contains tracker and live-behavior checks.

## Product Principles

- Keep tracking read-only and credential-free.
- Distinguish observed facts, uncertain estimates, and unknown states.
- Avoid guessing when chat replies cannot be attributed reliably.
- Make personal cooldowns and recent results easy to find during a stream.
