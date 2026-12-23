# Security policy

## Supported versions

Only the latest commit on `main` is supported.

## Reporting a vulnerability

Please do not open a public issue for security problems. Report them privately through GitHub's [private vulnerability reporting](https://github.com/p5Patricio/anti-recipes/security/advisories/new) for this repository. Include steps to reproduce and the impact you expect.

You should get a first response within 7 days.

## Scope notes

- The optional backend in `apps/server` is meant to run on your own machine or private network and is protected by a single bearer token (`API_TOKEN`). Do not expose it to the public internet.
- Secrets (`MONGODB_URI`, `API_TOKEN`, `GEMINI_API_KEY`) live only in `apps/server/.env`, which is gitignored.
- Backup files are plain, unencrypted JSON and contain personal data. Store them carefully.
