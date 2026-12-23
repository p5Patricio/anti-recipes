# Contributing to anti-recipes

Thanks for your interest in improving anti-recipes. This is a personal, local-first app maintained by one person, so small, focused contributions are the easiest to review.

## Before you start

- Read [AGENTS.md](AGENTS.md) for the architecture rules, conventions and privacy rules. They apply to human and AI contributors alike.
- Open an issue first for anything larger than a small fix, so we can agree on the approach before you write code.
- New dependencies need the maintainer's approval.

## Development setup

Requirements: Node 22+ (see `.nvmrc`). For the Android app you also need JDK 17 and the Android SDK.

```bash
npm ci
npm run typecheck
npm test
```

See [docs/development-guide.md](docs/development-guide.md) for the emulator, the optional local backend and Windows notes.

## Making a change

1. Branch from `main` using `feat/...`, `fix/...` or `docs/...`.
2. Write a failing test first when the change has testable behavior, then make it pass.
3. Keep commits focused, roughly 400 changed lines or less, with tests and docs in the same commit as the behavior.
4. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
5. Put every user-visible string in both `apps/mobile/src/i18n/en.json` and `es.json`. Never hardcode UI text or colors in components.
6. Update the matching document under `docs/` when behavior, schema or workflow changes.
7. Open a pull request against `main`. CI must pass: `npm ci`, `npm run typecheck` and `npm test` on Node 22.

## Privacy

This repository is public. Never commit personal data: body weight, real nutrition targets, meal history, backups, `*.db`, `*.sqlite`, `exports/` or any `.env` file. Use fictional data in tests, fixtures and screenshots.
