# UAT cases: MailTide O2, personal accounts on the shared domain (MTD-122)

- **Build:** the first build with O2 (branch feature/accounts-orgs).
- **Environment:** Production, https://mailtide.sentire.solutions.
- **Before this run (owner, in Dokploy, MailTide Web, Environment):** SIGNUP_OPEN=1; SYSTEM_MAIL_USER and SYSTEM_MAIL_PASSWORD of a MailTide mailbox that sends the confirmation emails (for example no-reply@mail.sentire.solutions; the owner pastes the password, never in chat); then deploy. Close sign-up again after the run (SIGNUP_OPEN=0) until the shared domain decision.
- **Test addresses:** local parts starting with `uat-` are not allowed (hyphen), so use `uattest.o2a` and similar; recovery emails the owner controls (Gmail plus-addressing works).
- **Automated checks (build chat):** address rules (reserved names, shape, look-alikes) unit-tested; one account per recovery email enforced by the database (case-insensitive).
- **Needs confirming on the live mail server:** that mailcow accepts `smtp_access` on edit/mailbox and the `edit/rl-mbox` call (O2-03, O2-04).

## O2-01 (P1): Sign-up closed by default
1. With SIGNUP_OPEN not set, open /signup and /login

Expected: /signup says "Sign-ups are not open yet"; /login shows no "Create a free one" link; POST /api/signup answers 403.

- [ ] Result:

## O2-02 (P1): Sign up for a personal mailbox
1. Open /signup. Name "UAT Test", address `uattest.o2a`, a 12+ character password, recovery the owner's Gmail
2. Click Create my mailbox

Expected: "Your mailbox is ready": uattest.o2a@mail.sentire.solutions can receive; the recovery email gets "Confirm your MailTide recovery email".

- [ ] Result:

## O2-03 (P1): Receive-only until confirmed, then sending works
1. Sign in as the new mailbox; send an email to CRCanlubo@sentire.solutions
2. Open the confirmation link from the recovery email
3. Sign in again and send the same email

Expected: 1. Sending is refused. 2. Sign-in page says "Recovery email confirmed. Your mailbox can send now." 3. Sent and delivered.

- [ ] Result:

## O2-04 (P2): First-week sending limit
1. As Platform Owner, check the new mailbox's rate limit in the mailcow admin (Mailboxes, edit, rate limit)

Expected: 20 per day. (After 7 days, at its next sign-in, it becomes 200 per day.)

- [ ] Result:

## O2-05 (P1): Refused sign-ups
1. Try addresses: admin, no.reply, sentire.team, ab, ana..reyes, the address from O2-02
2. Try the same recovery email again (any case)
3. Try a recovery email on @mail.sentire.solutions

Expected: each refused with a plain reason (reserved, shape, taken, "already has a MailTide mailbox", "outside MailTide's free domain"). Nothing created.

- [ ] Result:

## O2-06 (P1): A personal account is not in any organization
1. Signed in as the new mailbox: open the launcher; type "cr" in a new email's To

Expected: no Admin; no Sentire staff suggested.

- [ ] Result:

## O2-07 (P2): Staff can suspend and restore
1. As CRCanlubo@sentire.solutions: POST /api/platform/accounts {email, action: "suspend", reason: "UAT"} from the MailTide page
2. Try to sign in as the new mailbox
3. Restore it the same way

Expected: 1. ok. 2. Sign-in refused. 3. Sign-in works again. Both actions in the platform audit log with the reason. (The screen for this comes in O3.)

- [ ] Result:
