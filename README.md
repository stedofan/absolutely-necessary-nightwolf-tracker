# Absolutely Necessary Nightwolf Tracker (ANNT)

A read-only Twitch chat companion for the German Nightwolf community. Track observed `!fish` and `!pack` cooldowns without signing in or sending chat messages. The interface is German; source and documentation are English.

## Run

Requires Node.js 22 or newer.

```sh
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

For local development, open the URL printed by Vite; it includes the repository subpath. `npm run preview` serves the production build at the same subpath.

Enter your Twitch login and connect. Your username, observed cooldowns, counts and notification preferences are stored locally in your browser. Unknown means no reliable observation, not ready. Use demo mode to explore simulated data. Sound and desktop notifications are opt-in; notifications require browser permission and a secure context. The page must remain open for alerts. Never enter a password or OAuth token.

## GitHub Pages deployment

The production site is configured for `https://stedofan.github.io/absolutely-necessary-nightwolf-tracker/`. In the repository's **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. After a push to `main`, the CI workflow runs tests, typechecking, and a build; only a successful push run starts the Pages deployment job. Pull requests run CI without deploying. The job uses GitHub's official Pages actions and the `github-pages` environment. If the environment has protection rules, approve the deployment as required. Repository permissions and plan must allow GitHub Pages and Actions. No token or repository secret is needed.

## How it works and limitations

Only messages with IRC prefix login `nightwolf_ger_bot` are considered bot replies. Explicit fish and pack successes naming the selected user update the result and counts even if the command was missed or expired. A success confirms a 30-minute cooldown from the matching command only when that command is unambiguous; otherwise the previous cooldown remains uncertain or unknown. A fish trash result is recorded without awarding coins or starting a cooldown, because its cooldown behavior is not verified. Actionless cooldown replies require a unique pending command; ambiguous queue replies appear without guessing the action. Queued commands expire after two hours. Twitch message IDs prevent duplicate processing within the most recent 4,096 messages; untagged messages cannot be deduplicated. Nightcoins are the sum of observed awards, not an account balance. Chat formats can change. An explicit trusted bot announcement that Angeln and Kartenpacks are immediately available for everyone resets confirmed active cooldowns, for example: `Hype Train Stufe 6! Angeln und Kartenpacks sind für alle sofort wieder frei.` It does not establish readiness for an unknown or already expired cooldown. A delayed, unambiguous success can confirm that a command started an active cooldown before the reset; rejected or ambiguous commands cannot. Generic hype messages and unobserved events do not establish a reset.

The browser connects to `wss://irc-ws.chat.twitch.tv:443` and joins `#nightwolf_ger` read-only. An anonymous `NICK` connection was observed working on `#xqc` on 2026-11-29, but Twitch does not document or guarantee this approach. The [official Twitch IRC documentation](https://dev.twitch.tv/docs/chat/irc/) describes OAuth with `chat:read`; anonymous availability can change. ANNT reconnects after an interruption or reload if the live connection was active; manually disconnecting or entering demo mode stops automatic reconnection. Older saved data without a connection preference requires one manual connection. ANNT cannot recover messages missed while offline.

After disconnect or reload, saved cooldown timestamps remain visible as uncertain estimates because chat commands may have been missed. An elapsed uncertain estimate does not establish readiness or trigger an alert. A newly matched bot reply restores certainty. The latest matched catch and card remain stored locally. Demo mode feeds simulated chat messages through the same parser and does not replace saved live data.

## Implementation plan

1. Parse IRC messages, accept explicit outcomes, and associate actionless replies only when unambiguous.
2. Persist per-user cooldowns and preferences; reconnect and expose state to the dashboard.
3. Deliver the German dashboard, opt-in alerts, offline app shell and automated parser/cooldown checks.
