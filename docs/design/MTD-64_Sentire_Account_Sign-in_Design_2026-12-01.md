# MTD-64: signing in to MailTide with a Sentire Account (design, 1 Dec 2026)

- **Status:** design for the owner's review. No code. Decided 28 Nov: a master credential held only by MailTide, every use audited; Sentire Cloud goes to production first.
- **Part of:** plan O5 (MailTide_Accounts_and_Organizations_Plan_2026-12-01.md), MTD-122.

## The problem

Today a person signs in to MailTide with their mailbox address and password, and MailTide keeps both in the session because the mail server needs them for every IMAP, SMTP and CalDAV call. With a Sentire Account (OpenID Connect from Sentire Cloud, PKCE, ES256), MailTide never sees the mailbox password. It needs its own way into the mailbox.

## Design

| Part | How |
|---|---|
| Sign-in | MailTide becomes an app in Sentire Cloud's registry (client id, redirect `https://mailtide.sentire.solutions/auth/callback`). The ID token carries `org_id`, `org_role`, `app_access` and the entitlement summary. |
| Which mailbox | A table `account_mailboxes (account_id, mailbox, org_id, linked_at)`. A person links a mailbox once by typing its password (proves it is theirs); after that they open it with their Sentire Account. One account can link a personal mailbox and mailboxes in several organizations: this is the organization switcher of the mockup. |
| Mail (IMAP, SMTP) | A Dovecot master user, set in mailcow.conf (`DOVECOT_MASTER_USER`, `DOVECOT_MASTER_PASS`). MailTide signs in as `mailbox*master`. The master password lives only in MailTide's environment in Dokploy, pasted by the owner. |
| Calendar and contacts (SOGo) | SOGo does not accept the Dovecot master user. At link time MailTide creates a mailcow app password for the mailbox limited to DAV, stored sealed in MailTide's database (the same sealing as shared mailboxes). |
| Roles | From the token: OWNER, ADMIN, BILLING, MEMBER map to Org Owner, Org Admin, Billing Manager, Member (already built in `cloudmap.ts`). Developer stays a MailTide permission. The local roles table becomes a cache. |
| Audit | Every session that uses the master user writes an audit line (who, which mailbox, from where, when). Dovecot's own log keeps the master logins too. |

## Safety

1. The master user can open every mailbox, so it is used only by MailTide on the app server: Dovecot accepts master logins only from 91.90.80.4 (a passdb rule with an allowed IP), never from the internet.
2. MailTide uses it only for a mailbox the signed-in account has linked; the link needs the mailbox password once.
3. The password is rotated every 90 days and at once if a leak is suspected; it never appears in logs or in chat.
4. A login with the master user from any other IP is an alert (Beszel or the mail server's log watch).
5. Mailbox-password sign-in stays for phones and desktop apps (IMAP and SMTP clients) and as a fallback.

## Steps, after Sentire Cloud production is live

1. Owner: yes to the mail server change (mailcow.conf master user, Dovecot restart: about 1 minute without IMAP).
2. Owner: paste the master password into MailTide's environment in Dokploy.
3. Build: Cloud registry entry for MailTide; `/auth/callback`; `account_mailboxes`; linking screen; master-user IMAP and SMTP; DAV app passwords; audit lines. Estimate 10 hours plus UAT.
4. UAT: sign in with a Sentire Account, link a personal mailbox and an organization mailbox, switch between them, read, send, calendar, contacts; a master login from another IP is refused and alerted.

## Decisions for the owner

1. **Master user plus DAV app passwords, as above?** Recommended: yes; it is the 28 Nov decision with the calendar gap closed.
2. **Linking needs the mailbox password once?** Recommended: yes; without it anyone with a Sentire Account in the organization could open a colleague's mailbox.
3. **Keep mailbox-password sign-in as a fallback?** Recommended: yes, at least until every member has linked.
