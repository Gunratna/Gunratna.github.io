// The one place to connect the assistant to its service. Leave both empty and everything runs in the browser alone.
export const SERVICE = ''; // what `npx wrangler deploy` printed, like https://portfolio-assistant.NAME.workers.dev
export const TURNSTILE = ''; // the site key of the Turnstile widget. It is public. Its secret goes to the service, never in here
