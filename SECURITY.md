# Security policy

Thank you for helping keep Playdeck and its players safe.

## Supported versions

Playdeck is a web app that is continuously deployed: only the latest version receives security fixes.

| Version | Supported |
| --- | --- |
| `main`, live at https://playdeck.infaris.app | Yes |
| Tagged releases (`v*`) and their zip files | No, update to the latest `main` or release |
| Forks and self-hosted copies | No, but please report issues that also affect `main` |

Installed apps update themselves through the service worker, so players get a fix shortly after it is deployed.

## Reporting a vulnerability

**Please do not report security problems in public issues, pull requests or discussions.**

Report them privately on GitHub: **[Report a vulnerability](https://github.com/IAMichan/playdeck/security/advisories/new)**
(Security → Advisories → Report a vulnerability). Only the maintainer can see your report, and we can work on a fix and
an advisory together in private.

Please include:

- what is affected (a URL, a file in this repository, an `sk_*` function, a header) and the impact;
- steps to reproduce or a proof of concept, ideally against your own account or a local copy (`npm start`);
- your name or handle if you want to be credited.

If the GitHub form is not available to you, open a public issue that only says you have a security report and asks for
a private channel, without any details. English and Dutch are both fine.

The same contact is published in [`/.well-known/security.txt`](https://playdeck.infaris.app/.well-known/security.txt)
(RFC 9116), which `tools/headers.mjs` generates on every build.

## What happens next

| Step | Target |
| --- | --- |
| Acknowledgement of your report | within 7 days |
| First assessment (confirmed or not, severity, plan) | within 14 days |
| Fix deployed to https://playdeck.infaris.app | within 90 days; critical issues as fast as possible |
| Public advisory (GitHub Security Advisory, with a CVE when it applies) | after the fix is live |

Playdeck is maintained by one volunteer, so these are targets, not guarantees; we will keep you informed if something
takes longer.

## Disclosure policy

We follow coordinated disclosure. Please give us the time above to fix the problem before you publish anything, and
don't share details with others in the meantime. Once the fix is live we publish a GitHub Security Advisory that
credits you (unless you prefer not to be named), and you are free to write about it. There is no bug bounty.

## Scope

In scope:

- **The web app**: all JavaScript in `js/`, `sw.js` and `index.html`, for example cross-site scripting through player
  names, room messages, duel codes, share links or creations from the gallery, problems in the service worker cache,
  or the sign-in flow (`js/core/cloud.js`, `js/shell/login.js`).
- **Headers and the Content-Security-Policy**: the CSP in `index.html` and the headers from `tools/headers.mjs`.
- **Community games (game packs)**: the isolation of `pack.html` and `pack-fetch.html` (sandboxed frames with their
  own CSP) and the checks in `js/packs/` ([docs/game-packs.md](docs/game-packs.md#security-model)), for example a pack
  that reads or changes Playdeck's storage, profiles, account, cookies or another pack's data, runs code in Playdeck's
  origin, reaches the network, gets past the message checks or earns more than the documented XP. What a pack shows
  inside its own frame, and packs that are merely bad or rude games, are out of scope: players install them on purpose.
- **The online features**: the database rules in `server/schema.sql` (Row Level Security, grants,
  `SECURITY INVOKER`/`SECURITY DEFINER` functions, secret and token handling), for example reading or changing another
  player's data, rooms, games, cloud data or creations.
- **The edge functions** in `server/functions/` (`feedback` and `turn-push`).
- **The build and CI**: `tools/` and `.github/workflows/`, for example a way to get untrusted code into a deploy.

Out of scope:

- The Infaris Hosting platform itself (Data API, Auth, Realtime, edge runtime): please report those to Infaris.
- Third-party services the app talks to, such as push services and the public STUN server used for Nearby.
- The publishable Data API key in `js/config.js`: it is public by design. A report is in scope if it shows the key
  grants more than the `sk_*` functions intend.
- Cheating in games, duels or leaderboards without a server-side cause: duel codes are signed by a checksum, not a
  secret, by design.
- Denial of service, load testing, spam, social engineering and physical attacks.
- Reports from automated scanners without a demonstrated impact, and missing best practices without an exploit.

## Safe harbour

We will not take legal action against, or ask anyone to take action against, people who research and report security
problems in good faith and in line with this policy: avoid privacy violations, data destruction and service
disruption, only use accounts you own or have permission to use, stop and report as soon as you reach other people's
data, and give us reasonable time to fix the problem before disclosure. If in doubt, ask first through the private
report form.
