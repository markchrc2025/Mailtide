# UAT cases: MailTide O4, organization life (MTD-122)

- **Build:** the first build with O4 (branch feature/accounts-orgs).
- **Environment:** Production. Use the "UAT Org" made in O3 (never Sentire Solutions or MCRC). The owner signs in; the tester never types a password.
- **Needs:** in UAT Org, a second mailbox (create it in Admin > Mailboxes, for example second@<domain>).
- **Automated checks (build chat, Postgres 16, stand-in mail server):** closing stops sending for every mailbox and keeps the Admin Console reachable; reopening turns sending on; nothing is released before 30 days; after 30 days the organization is closed, its domains are released and switched off on the mail server, and the domain can be connected again (an unfinished claim no longer blocks it); a dispute allows one open proved claim per domain.
- **Not in this phase:** a person in several organizations with one sign-in (needs the Sentire Account, O5). Today a member is always a mailbox on the organization's domains.

## O4-01 (P1): Transfer ownership
1. As UAT Org's Org Owner: Users and roles > Transfer ownership, pick second@<domain>, Transfer
2. Look at Members; then sign in as second@<domain> and open Admin

Expected: 1. "Ownership transferred. You are now Org Admin." 2. second@ is Org Owner, you are Org Admin; second@ sees Transfer ownership; the audit log has the transfer.

- [ ] Result:

## O4-02 (P1): Only an Org Owner can transfer; the last owner stays
1. As the Org Admin (the old owner), look for Transfer ownership
2. As second@ (only Org Owner), change your own role to Org Admin in Members

Expected: 1. No Transfer ownership button. 2. Refused: "An organization needs at least one Org Owner. Make someone else Org Owner first."

- [ ] Result:

## O4-03 (P1): Close and reopen
1. As the Org Owner: Plan and billing > Close organization; type a wrong name, then the right name
2. Try to send an email from a UAT Org mailbox; open Admin Home
3. Plan and billing > Reopen the organization; send again

Expected: 1. Button stays disabled with the wrong name; closing works with the right one. 2. Sending refused; Home shows "This organization is closing" and members can still read and download mail. 3. Sending works again; audit log has close and reopen.

- [ ] Result:

## O4-04 (P2): Release after 30 days (simulated)
1. Close UAT Org again. Ask the build chat to move its release date into the past (database), then open Platform > Organizations

Expected: UAT Org is gone from the list; its domain no longer takes mail on MailTide; the domain can be connected again by another organization. Mailbox data is kept until the Platform Owner deletes it.

- [ ] Result:

## O4-05 (P2): Domain dispute
1. As Platform Owner: Platform > Organizations > Domain dispute: a UAT domain held by one test organization, claimed by another test organization; Open dispute
2. Click Check before the TXT record exists; then the owner adds it at GoDaddy; Check

Expected: 1. A TXT record to send to the claiming organization. 2. "not found yet", then "moved". The domain shows under the claiming organization; both organizations' audit logs and the platform log record it.

- [ ] Result:
