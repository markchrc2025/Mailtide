# UAT cases: MailTide O5, Sentire Cloud alignment (MailTide side) (MTD-122)

- **Build:** the first build with O5 (branch feature/accounts-orgs).
- **Scope:** only what works without Sentire Cloud production: the event receiver (off until CLOUD_EVENT_SECRET is set), the link from a MailTide organization to its Cloud organization, and the mapping of Cloud's states, roles and limits. Signing in with a Sentire Account is designed (docs/design/MTD-64_Sentire_Account_Sign-in_Design_2026-12-01.md) and waits for Cloud production and the owner's yes.
- **Automated checks (build chat, Postgres 16, stand-in mail server, events signed exactly as Sentire Cloud's signBody at commit e280cf6):** wrong secret and a 10-minute-old timestamp refused; old and new secret both accepted (rotation); unlinked organization ignored; ACTIVE sets the plan, sending on, 10 GB mailboxes and 100 an hour; the same event twice is applied once; an older version is ignored; READ_ONLY turns sending off; every change in the audit log.

## O5-01 (P1): Receiver is off by default
1. With CLOUD_EVENT_SECRET not set, POST anything to /api/cloud/events

Expected: 503 "Sentire Cloud events are not switched on."

- [ ] Result:

## O5-02 (P1): Link an organization to Sentire Cloud
1. As Platform Owner: Platform > Organizations, type a Cloud organization id for UAT Org, Save
2. Type the same id for another organization, Save
3. As any other staff role or member, look at the column

Expected: 1. Saved; UAT Org's audit log and the platform log record it. 2. Refused: already linked. 3. Read-only.

- [ ] Result:

## O5-03 (P2): Events from Sentire Cloud staging (only when Cloud staging can deliver to MailTide)
1. Owner sets CLOUD_EVENT_SECRET in MailTide (the same secret as MailTide's app entry in Cloud staging) and deploys
2. In Cloud staging, activate a Mail plan for the linked test organization; then suspend it

Expected: 1. Receiver on. 2. UAT Org's plan follows (Plan and billing), sending works while ACTIVE and stops while READ_ONLY (receiving continues); audit lines "Plan from Sentire Cloud ...".

- [ ] Result:
