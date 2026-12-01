# UAT cases: MailTide O1, organizations as real records (MTD-122)

- **Build:** the first build with O1 (branch feature/accounts-orgs). Check /api/health.
- **Environment:** Production, https://mailtide.sentire.solutions. The owner signs in; the tester never types a password.
- **What changed:** organizations are records with an id and their own domains; roles, invitations, shared mailboxes and audit lines are keyed by id (old rows moved on first start). `mail.sentire.solutions` is a shared domain: its mailboxes are personal accounts. Sentire staff come from a staff table, not the ADMIN_EMAILS setting. The Plan and billing card shows the real plan.
- **Automated checks (build chat, Postgres 16):** migration run twice over rows shaped like production (keyed by name, one duplicate owner row): rows move to ids, nothing duplicated. orgOf and roleOf give the expected organization and role for Sentire, MCRC, the MCRC apps' sender and a shared-domain address.

## O1-01 (P1): Nothing lost in the move
1. Sign in as CRCanlubo@sentire.solutions, open Admin
2. Users and roles; Aliases and shared mailboxes; Audit log (last 30 days)

Expected: 1. Sentire Solutions opens. 2. The same members and roles as before (test@ still Org Admin if it was), support@sentire.solutions still listed with its members, older audit lines still there.

- [ ] Result:

## O1-02 (P1): Shared-domain mailboxes are personal accounts
1. Sign in as free-test@mail.sentire.solutions (owner signs in)
2. Open the launcher; start a New email and type "cr" in To

Expected: 1. Mail opens. 2. No Admin entry. Suggestions show only this person's own contacts and people they wrote to; no Sentire staff addresses.

- [ ] Result:

## O1-03 (P1): The last Org Owner cannot be removed
1. As CRCanlubo@sentire.solutions, Users and roles: try to change your own role to Org Admin

Expected: refused with "An organization needs at least one Org Owner. Make someone else Org Owner first." Role unchanged.

- [ ] Result:

## O1-04 (P2): Plan and billing shows the real plan
1. Admin Home as CRCanlubo@sentire.solutions
2. Admin Home as christian.canlubo@mcrctas.com

Expected: 1. "Internal" with a "Sentire" chip, not "Complimentary". 2. "No plan yet" with "Choose a plan" until the Platform Owner grants or MCRC pays.

- [ ] Result:

## O1-05 (P2): Organizations stay apart
1. As christian.canlubo@mcrctas.com: Domains, Mailboxes, Audit log

Expected: only MCRC's domains (mcrctas.com, mail.mcrctas.com), mailboxes and audit lines.

- [ ] Result:
