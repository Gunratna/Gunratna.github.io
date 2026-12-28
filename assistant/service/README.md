# The service behind the assistant

One Cloudflare Worker on the free plan. It holds the key, picks a model, keeps the shared memory and counts the day. The site works without it: then every answer comes from what is already written down.

## Set it up once

You need a computer with a browser. Nothing here asks for a card. Keys go into Cloudflare only, never into a chat, a file or GitHub.

**1. Cloudflare**

1. Open an account at cloudflare.com and confirm the email.
2. In the dashboard go to **Workers & Pages**, then **Create application**, then **GitHub**. Sign in to GitHub when it asks and choose the repository `Gunratna.github.io`.
3. Change the name to `portfolio-assistant`. It has to be the same as in `wrangler.jsonc`. Set **Root directory** to `assistant/service`. Leave the build command empty and the deploy command at `npx wrangler deploy`.
4. Press **Save and Deploy**. When it is done, the page shows an address like `https://portfolio-assistant.NAME.workers.dev`. Cloudflare's own models work from this moment.
5. In the Worker open **Settings**, **Build**, **Build watch paths** and set the include path to `assistant/*`. Then a change to the website alone does not deploy the service again.

From then on the address can be reached by anyone who knows it, with the limits below.

**After that, GitHub puts it online**

`.github/workflows/assistant.yml` runs the tests after every change in `assistant/` on `main` and then deploys the service. It needs two secrets in this repository, under **Settings**, **Secrets and variables**, **Actions**:

- `CLOUDFLARE_API_TOKEN`: a token made at Cloudflare with the policy **Edit Cloudflare Workers**, for this one account.
- `CLOUDFLARE_ACCOUNT_ID`: the id of that account.

The token can change every Worker in the account, so it belongs in that setting only. The keys of the service itself stay at Cloudflare, and a deploy leaves them as they are. Cloudflare can also build from GitHub by itself, but it stopped picking up changes here in December 2026, without a message.

**2. OpenRouter (three more free models, 50 calls a day)**

1. Open an account at openrouter.ai. Don't add credits.
2. Under **Keys**, create a key and name it `portfolio`. Copy it.
3. Back in Cloudflare: the Worker, **Settings**, **Variables and Secrets**, **Add**. Choose the type **Secret**, name it `OPENROUTER_API_KEY`, paste the key, press **Deploy**.

**3. The check for bots (recommended, because the site is public)**

1. In Cloudflare open **Turnstile** and add a widget. The hostname is `gunratna.github.io`, the mode is **Managed**.
2. It shows two values. The **secret key** goes into the Worker as a second secret, named `TURNSTILE_SECRET`. The **site key** is public and goes into the site.

**4. Join it to the site**

Write the address into `site/ai/page/js/service-address.js` as `SERVICE`, and the site key as `TURNSTILE`. Neither is a secret. Keep `assistant/page/js/service-address.js` the same.

## See if it works

    node check.mjs https://portfolio-assistant.NAME.workers.dev

It says which models can be reached and asks two questions. One should be answered by a model, one should be turned away.

## From a terminal instead

    cd assistant/service
    npm install
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put OPENROUTER_API_KEY
    npx wrangler secret put TURNSTILE_SECRET

## What it can do

| Address | What it does |
|---|---|
| `POST /ask` | One question in, the six checks and the answer out, as a stream of events |
| `POST /pass` | Swaps a Turnstile token for a pass that lasts half an hour |
| `GET /today` | What is left of the day, which models are connected, the last journeys without any words of the questions |
| `/mcp` | The door for other assistants, with four read-only tools |
| every night at 2:00 in India | It asks itself a few test questions and keeps the score |
| `GET /trial` | For now: how the free models do in a test, 5 answers a minute, inside the day's free allowance |

To try the door from an assistant that speaks MCP, add a remote server with the address `https://portfolio-assistant.NAME.workers.dev/mcp`.

## What protects it

- Only `https://gunratna.github.io` may use it from a browser. Change `ORIGINS` in `wrangler.jsonc` if the site moves.
- 10 questions a minute for each visitor, and a daily share for each visitor.
- One allowance a day for everybody. A model is called only after its cost has been set aside, so a rush cannot spend more.
- Past a limit, Cloudflare's free plan stops with an error and sends no bill. The page then shows the written answers.
- An address is turned into a code with a key that changes every day, and it is not kept.

## Checked, and not checked

`npm test` runs 18 tests in Cloudflare's local runtime, with pretend models. The service is live since 24 December 2026. Not checked yet: whether every request stays inside the free plan's 10 milliseconds of computing time. Look at that in the Worker's **Metrics** on the first day.
