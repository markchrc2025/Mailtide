# UAT cases: MailTide O0, MCRC as its own organization (MTD-122)

- **Build:** the first build that contains O0 (branch feature/accounts-orgs). Check /api/health.
- **Environment:** Production, https://mailtide.sentire.solutions
- **Accounts:** christian.canlubo@mcrctas.com (after mcrctas.com and the mailbox are created, MTD-121), CRCanlubo@sentire.solutions, test@mailtide.sentire.solutions. The owner signs in; the tester never types a password.
- **Rule:** organizations the Platform Owner creates get their Org Owner named directly. Nobody becomes Org Owner by signing in first.
- **Automated check (build chat):** the schema runs twice on Postgres 16 and leaves one owner row and one audit line.

## O0-01 (P1): MCRC's named owner opens MCRC's Admin Console
1. Sign in as christian.canlubo@mcrctas.com
2. Open the launcher, then Admin
3. Open Users and roles, then Audit log

Expected: 2. Admin opens for "MCRC Tax and Accounting Services". 3. christian.canlubo@mcrctas.com is Org Owner; the audit log has "Named Org Owner by the Platform Owner".

- [ ] Result:

## O0-02 (P1): The organizations stay apart
1. As christian.canlubo@mcrctas.com, look at Domains, Mailboxes and Shared mailboxes
2. Sign in as CRCanlubo@sentire.solutions, open Admin

Expected: 1. Only mcrctas.com and mail.mcrctas.com and their mailboxes; nothing of Sentire Solutions. 2. Sentire Solutions as before, without mcrctas.com.

- [ ] Result:

## O0-03 (P1): Signing in does not make anyone owner
1. Sign in as test@mailtide.sentire.solutions, open the launcher

Expected: no Admin entry (Member). Sentire Solutions' audit log has no new owner line.

- [ ] Result:
