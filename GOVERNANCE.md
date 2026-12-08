# Governance

Playdeck is a small open-source project with a single maintainer. This page says who decides what, and how that can
grow.

## Maintainers

| Maintainer | Areas |
| --- | --- |
| [@IAMichan](https://github.com/IAMichan) | everything: games, app, server, releases, hosting at https://playdeck.infaris.app |

The maintainer reviews and merges pull requests, triages issues, applies server migrations, cuts releases, runs the
production hosting and handles security reports and code of conduct reports.

## How decisions are made

- **Day to day**: in pull requests and issues. Anyone may comment; the maintainer decides and explains the decision
  when it is not obvious.
- **New games and larger changes** (a new mode, a new dependency of any kind, changes to the server schema, the game
  contract or the privacy of players) start as an issue, so the idea can be discussed before anyone writes a lot of
  code.
- **Guiding principles** that decisions are weighed against: works offline, no ads or trackers, no runtime
  dependencies, free for everyone, every text in English and Dutch, every game playable on a 360 px phone, and adding a
  game stays one file.
- **Response times**: issues and pull requests usually get a first answer within a week. Security reports follow the
  timeline in [SECURITY.md](SECURITY.md).

## Becoming a maintainer

Contributors who have made several good pull requests, reviewed others' work and helped in issues over a few months
can be invited to become a maintainer, or can ask. A new maintainer is added to this file and to
[`.github/CODEOWNERS`](.github/CODEOWNERS), and gets write access. Once there are two or more maintainers:

- every pull request needs an approving review from another maintainer before it is merged;
- decisions that cannot be settled in a pull request are made by consensus among the maintainers, and otherwise by
  @IAMichan as project lead;
- a maintainer who is inactive for a year may be moved to an "emeritus" list, with thanks.

## Changing this document

Changes to governance are made by pull request and need the approval of the project lead.
