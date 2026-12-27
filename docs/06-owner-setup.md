# Set up Qadam: the steps only the owner can do

The site is live at **https://qadam-gamma-seven.vercel.app**. People can open it, but nobody can finish a sign-up until steps 1–5 are done. Do steps 1–6 in this order; plan about 50 minutes. Keep passwords and secret keys out of chats and out of Git.

Commands run in a terminal that is open in the project folder (in VS Code: **Terminal → New Terminal**). The file `.env.prod.local` lies in the same folder; Finder hides it, the code editor shows it.

| Step | What it switches on | Time |
|---|---|---|
| 1. Google sign-in | sign-up for students, teachers and committees | 15 min |
| 2. Supabase sign-in settings | links that lead back to the site, room for a whole school at once | 5 min |
| 3. Gmail as the sender | codes and password resets by e-mail | 10 min |
| 4. Three secrets in Vercel | statistics, scheduled tasks, certificate files | 5 min |
| 5. The school and your admin account | the first school, its join code, `/admin` | 5 min |
| 6. Telegram bot | notifications in Telegram | 10 min |
| 7. Before and after the launch day | phones, coupons, load, backups | half a day |

## 1. Google sign-in

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project named «Qadam».
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) and press **Get started**. App name `Qadam`, your support address, audience **External**, your contact address.
3. **Data Access → Add or remove scopes:** `openid`, `…/auth/userinfo.email` and `…/auth/userinfo.profile`, nothing else.
4. **Audience → Publish app.** The status has to be **In production**: in «Testing» only people from a list of yours can sign in, 100 at most.
5. **Clients → Create client → Web application.** Authorised redirect URI:
   ```
   https://jkjkmvxjhqndsfmoelkf.supabase.co/auth/v1/callback
   ```
   Google then shows the client ID and the client secret.
6. In [Supabase](https://supabase.com/dashboard/project/jkjkmvxjhqndsfmoelkf) open **Authentication → Sign In / Providers → Google**, switch it on, paste both and save.

It works when «Продолжить с Google» on the site shows Google's list of accounts and leads back to the site. Try it after step 2, and not with the address that becomes the admin in step 5.

## 2. Supabase sign-in settings

In the same Supabase project, under **Authentication**:

- **URL Configuration.** Site URL: `https://qadam-gamma-seven.vercel.app`. Redirect URLs, one per line:
  ```
  https://qadam-gamma-seven.vercel.app/**
  https://qadam-*-kassymzhomartshubay-6390s-projects.vercel.app/**
  http://localhost:3000/**
  ```
- **Sign In / Providers → Email.** On, with «Confirm email» on. Length of the code (OTP) 6, valid for 3600 seconds. Shortest password 8.
- **Rate Limits.** A whole school shares one internet address, so the defaults are too low. Per 5 minutes: sign-ups and sign-ins 1500, verifications 1500, token refreshes 3000. If a number is refused, take the highest one that is accepted. On the day after the launch they go back (step 7).

Under **Project Settings**:

- **JWT Keys.** When the current key is ECC (P-256), there is nothing to do. When it is the old shared secret (HS256), press **Migrate JWT secret**, then **Rotate keys**: now the current key is ECC (P-256).
- **Data API.** Exposed schemas: `public` only.

Save every page, reload it and look whether your values are still there.

## 3. Gmail as the sender

1. Use a separate Gmail account, not a personal one. Switch on 2-step verification, then create an [app password](https://myaccount.google.com/apppasswords). Google shows its 16 letters once.
2. Supabase → **Authentication → Emails → SMTP Settings**: custom SMTP on, sender e-mail and user name = the Gmail address, sender name `Qadam`, host `smtp.gmail.com`, port `587`, password = the 16 letters without spaces. Save.
3. **Authentication → Emails → Templates** can be changed only now. In three templates replace the subject and the whole text; the text is everything in the file:

   | Template | Subject | Text |
   |---|---|---|
   | Confirm sign up | `Код Qadam: {{ .Token }}` | [`supabase/templates/confirmation.html`](../supabase/templates/confirmation.html) |
   | Magic link or OTP | `Код Qadam: {{ .Token }}` | the same file |
   | Reset password | `Qadam: новый пароль · жаңа құпиясөз · new password` | [`supabase/templates/recovery.html`](../supabase/templates/recovery.html) |

4. **Authentication → Rate Limits:** e-mails 100 per hour. Supabase has just set 30.
5. Test it: on the sign-in page of the site enter an address of yours (not the one of step 5) and press «Получить код на почту». The letter comes from Qadam and has six digits in the subject.

## 4. Three secrets in Vercel

[Vercel](https://vercel.com/dashboard) → project **qadam** → **Environment Variables** (in the menu at the side or under **Settings**), each for **Production** only:

| Name | Value |
|---|---|
| `SUPABASE_SECRET_KEY` | Supabase → **Project Settings → API Keys** → the key that starts with `sb_secret_` |
| `ANALYTICS_SECRET` | a new random value |
| `CRON_SECRET` | another new random value |

This command prints one random value; run it once per secret:

```bash
openssl rand -hex 32
```

New values count only from the next deployment: open **Deployments**, press the three dots of the newest production deployment, then **Redeploy**, and wait for **Ready**.

After step 5 you see on `/admin` whether it worked: on the card «Состояние» the line «Поддержка базы» shows a time within the last 15 minutes. Until the evening tasks have run once, the card says «Нужно проверить»; that is right.

## 5. The school and your admin account

1. In `.env.prod.local` the public values are filled in. Add `SUPABASE_SECRET_KEY` (the same key as in step 4) and `ADMIN_EMAIL` (your mailbox; it must not have an account on the site yet).
2. Run this. It shows the target and waits until you type `yes`; the last line is `seed-hosted: done`:

```bash
pnpm exec tsx --env-file=.env.prod.local scripts/seed-hosted.ts --target=prod
```

3. It has created the school BINOM and its partners, and printed the **join code** of the school once: students enter it when they sign up. If it is lost, make another one on `/admin/schools` → BINOM → «Новый код школы». Your admin password stands in the new file `.secrets/prod-passwords.txt`; put it into your password manager.
4. On the sign-in page choose «Войти с паролем», sign in with that address and password, then open `/admin`.
5. The deputy head signs up as a teacher and picks «Завуч» in the last question. On `/admin` press «Назначить завучем» under «Запросы прав завуча»: this confirms them too. From then on they confirm teachers and students themselves.

## 6. Telegram bot

1. In Telegram write to [@BotFather](https://t.me/BotFather): `/newbot`, name `Qadam`, a username that ends in `bot`. It answers with the token. Then `/setjoingroups` → your bot → **Disable**.
2. In `.env.prod.local` add `TELEGRAM_BOT_TOKEN` (the token) and `TELEGRAM_WEBHOOK_SECRET` (a new random value, command in step 4). This line has to be there too, without a slash at the end: `NEXT_PUBLIC_SITE_URL=https://qadam-gamma-seven.vercel.app`.
3. Run:

```bash
node --env-file=.env.prod.local scripts/set-webhook.mts
```

4. The last line that it prints, from `{` to `}`, is the value of `TELEGRAM_BOT_INFO`. Add `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` and `TELEGRAM_BOT_INFO` to Vercel (Production only), all three at once, and redeploy as in step 4. With `TELEGRAM_BOT_INFO` alone the site would offer a link to a bot that cannot answer.
5. Test it: on the site open `/me/settings` → «Уведомления» → «Связать Telegram», then press **Start** in Telegram. The bot greets you, the site says «Telegram связан», and on `/admin` the card «Состояние» says «ошибок нет» about the webhook.

## 7. Before and after the launch day

- [ ] Create the campaign on `/admin/campaigns` («Новая кампания») with the values of [docs/04](04-launch-runbook.md) §7.2, then press «Запустить». Its address must be `binom`: the poster and the printed kit lead to `/go/binom`. It starts in test mode. For the rehearsal its times must include the rehearsal; afterwards set those of the launch day.
- [ ] Five volunteers and one in reserve sign up. Give them the right to scan on the page of the campaign: «Добавить координатора». It ends by itself two hours after the coupons do.
- [ ] Sign up on `/go/binom` with a real iPhone and a real Android phone, on mobile internet and on the school's Wi-Fi.
- [ ] On one phone sign up with Google, sign out, and sign in as somebody else: Google must show its list of accounts.
- [ ] Open one certificate as a PDF on an iPhone, in Safari and from the app on the home screen.
- [ ] Open the link of the poster inside Instagram, TikTok and Telegram: it must offer to open the browser.
- [ ] On the page of the campaign press «Создать тестовый купон» and scan it with the phones of two volunteers: the first shows green, the second red.
- [ ] After the rehearsal press «Перевести в боевой» on the same page. This also deletes the test coupons.
- [ ] Print the kit: [`docs/launch-kit/README.md`](launch-kit/README.md).
- [ ] Let a native reader check the Kazakh texts: [`messages/kk.review.md`](../messages/kk.review.md).
- [ ] The official seals of BINOM and BI Group: once you have the files (PNG or JPEG, 1 MB at most) and the written permission, use «Загрузить печать» on `/admin/partners`. Until then certificates show the school's confirmation without a seal.
- [ ] For a load test install k6 (`brew install k6`) and follow [`docs/04-launch-runbook.md`](04-launch-runbook.md) §8.

**On the day before the launch and on the day after it: a backup.** Docker Desktop has to run. The command asks twice for a passphrase of at least 12 characters; keep it in your password manager, because nothing else opens the backup:

```bash
set -a; source .env.prod.local; set +a; scripts/backup-db.sh --remote="$SUPABASE_PROJECT_REF"
```

It worked when the end says `Saved, encrypted:` and names three files in `~/qadam-backups`. If it asks for an access token, run `pnpm exec supabase login` once. If it cannot connect, use the hotspot of your phone: some networks block databases.

**On the day after the launch: the limits of step 2 back to normal.** Supabase → **Authentication → Rate Limits**, per 5 minutes: sign-ups and sign-ins 30, verifications 30, token refreshes 150. E-mails stay at 100 per hour. Save, reload and look whether the numbers are there.

All users share these limits, because the app renews their sessions from Vercel's servers. If people later read that too many are asking («Слишком много попыток»), raise only the token refreshes, in small steps, never the verifications.

## Later

Finished PDFs of certificates are kept. After a change of something printed on every one of them (the layout, a text, the address of the site) throw the kept files away once; the next download draws new ones, the certificates themselves stay as they are. The command says how many files there are and waits until you type `yes`:

```bash
pnpm exec tsx --conditions=react-server --env-file=.env.prod.local scripts/purge-certificate-cache.ts --target=prod
```
