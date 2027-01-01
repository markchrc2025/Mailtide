# UAT: MailTide 0.12.1, mailboxes and receiving before the MX change (MTD-142)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.12.1). Production.
Never type a password. The owner signs in and types every password himself.
Replaces steps 2 to 4 of O3-06 in UAT_MTD_accounts-orgs-O3_Cases.md.
Rule under test: a domain's MX record is never shown until the domain has a mailbox and receiving is on.

Cases marked SWITCH move real email. Run them only on the day the owner chooses, with his yes. Every other case leaves the domain's email where it is.

## Connect your domain (signed in as mabekaert@mail.sentire.solutions, avantopia.net)

- [ ] **CO-01 It opens on Mailboxes.** Account menu, Connect your domain. Expected: step 5 of 6, "Create the mailboxes on avantopia.net". No MX record on the page.
- [ ] **CO-02 Own mailbox first.** HUMAN: the owner types the address, name and a 12+ character password, then Create my mailbox. Expected: the address is listed with an Org Owner chip. The page now offers "Add another mailbox".
- [ ] **CO-03 A second mailbox.** HUMAN: add one more real address with a temporary password. Expected: listed without a chip. Skip if Avantopia needs only one address.
- [ ] **CO-04 Same address twice.** HUMAN: add an address that is already in the list. Expected: "already exists", and nothing is added.
- [ ] **CO-05 Progress is kept.** Reload the page. Expected: still step 5, with the same mailboxes.
- [ ] **CO-06 Switch step.** Click Continue. Expected: "Switch avantopia.net to MailTide" with three steps, a warning not to change the MX yet, and no MX value. "Switch later" goes back to mail.
- [ ] **CO-07 Email is untouched.** Send an email from Gmail to the avantopia.net address. Expected: it arrives in Microsoft 365 as before, not in MailTide.

## Admin Console (signed in as an Org Owner)

- [ ] **CO-08 Live domains look the same.** Sentire Solutions, Domains. Expected: sentire.solutions and mailtide.sentire.solutions are Live, with all their records, MX included.
- [ ] **CO-09 A new domain.** Connect a spare domain and prove it with its TXT record. Expected: "Don't change its MX record yet", and only DKIM and DMARC are shown. In the list it says "Not receiving". Needs a spare domain; otherwise mark Not tested.
- [ ] **CO-10 No mailbox, no receiving.** Open that domain's Details. Expected: "Mailboxes ready: 0" and Turn on receiving is greyed out.

## SWITCH day (only with the owner's yes)

- [ ] **CO-11 SWITCH Turn on receiving.** Click Turn on receiving and confirm. Expected: "Receiving is on", then the MX and SPF to change, each with its value now.
- [ ] **CO-12 SWITCH Put off.** Before any DNS change, click Put off the switch. Expected: back on the Mailboxes step; email still goes to Microsoft 365.
- [ ] **CO-13 SWITCH Go live.** Turn on receiving again, change MX and SPF, then Check now. Expected: "is live". No email sent during the change is returned to its sender.
- [ ] **CO-14 SWITCH Sign in.** Click Sign in to my new mailbox. Expected: the sign-in page has the new address filled in. After the owner signs in, the Admin Console opens on Avantopia as Org Owner.
