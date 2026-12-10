# Gift registry app

A phone app where someone with a birthday, wedding, leaving do or other occasion posts what they wish for, shares a link, and guests chip in any amount toward each wish, anonymously.

- Product spec: kept in the project's Claude Doc "Gift registry app: product spec".
- Clickable prototype: the project's "Gift registry app prototype" canvas.

## What's in here

| Folder | What it is |
| --- | --- |
| `apps/mobile` | iPhone and Android app (Expo, React Native, expo-router) |
| `apps/web` | Guest web page opened from the share link (Next.js) |
| `packages/shared` | Code both apps use: the round-up fee calculation, shared types |
| `supabase/migrations` | Database tables and privacy rules (Supabase / Postgres) |
| `scripts/check-migrations.mjs` | Runs the migrations in memory and checks the privacy rules |

## Privacy rules (enforced in the database)

- Only a registry's owner sees how much each wish has raised. Guests never do.
- Owners see givers only by the username they picked for that event, with their message. Never real names, and never per-person amounts.
- Contributions are only written by the server after Stripe confirms payment, never directly by the app.

## Money

Each gift is rounded up to the next whole pound or dollar: the recipient gets the full gift, the card fee is paid from the round-up, and the app keeps the rest, plus any optional tip. See `packages/shared/src/fees.ts`.

## Running checks

```sh
npm install
npm test          # fee calculation tests
npm run test:db   # database privacy checks
```

## Running the apps

First time only, copy the settings files (the values in them are public):

```sh
cp apps/mobile/.env.example apps/mobile/.env
cp apps/web/.env.example apps/web/.env.local
```

Then:

```sh
npm install
npm run mobile    # Expo dev server: scan the QR code with the Expo Go app
npm run web       # guest web page on http://localhost:3000
```

### Database set-up

Run each file in `supabase/migrations` once, in name order, in the Supabase SQL Editor.

### Sign-in emails

Sign-in uses a 6-digit code sent by email. In Supabase, open Authentication › Emails and make sure both the "Magic link" and "Confirm signup" templates include `{{ .Token }}`, so the email shows the code.

## Accounts needed before going live

- Supabase project (database, sign-in, file storage)
- Stripe account with Connect enabled (UK and US)
- Expo account (builds and app store submission)
- Apple Developer Program and Google Play Console accounts (publishing)
