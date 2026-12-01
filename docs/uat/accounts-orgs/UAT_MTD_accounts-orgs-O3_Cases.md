# UAT cases: MailTide O3, Connect your domain (MTD-122)

- **Build:** the first build with O3 (branch feature/accounts-orgs).
- **Environment:** Production, https://mailtide.sentire.solutions.
- **Needs:** a personal account (from O2, or free-test@mail.sentire.solutions), and a spare domain the owner controls at GoDaddy for the test (not mcrctas.com, not sentire.solutions). The owner adds the DNS records himself (DNS saves need his yes).
- **Rules:** Complimentary is given only by the Platform Owner, never chosen or requested. The first to prove a domain with its TXT record owns it on MailTide. Nothing goes on the mail server before the proof, and the mail server takes mail for the domain only when its MX and SPF point here.
- **Automated check (build chat, Postgres 16 and a stand-in mail server with simulated DNS):** no grant, no plan; grant used once; shared domain and taken domain refused; wrong record waits; right record wins; a second person is told "taken"; organization created with the granted plan; domain added switched off, switched on at MX plus SPF; registrant's new mailbox is Org Owner; personal mailbox stays personal; every step in the audit log.

## O3-01 (P1): Without a plan from Sentire, a personal account cannot continue
1. As the personal account: account menu > Connect your domain. Type the spare domain, Continue

Expected: Plan step shows Mail Starter and Mail Business, the note "Payment opens soon. Until then, only accounts that Sentire has given a plan can connect a domain", and the button is disabled. No Complimentary option anywhere.

- [ ] Result:

## O3-02 (P1): The Platform Owner grants a Complimentary plan
1. As CRCanlubo@sentire.solutions: account menu > Platform > Complimentary plans
2. Grant Mail Business to the personal account's address, until a date next year, reason "UAT"
3. As any non-staff account, open /platform

Expected: 2. Listed as "Not used yet". 3. Sent back to mail (staff only). Platform audit log has the grant with the reason.

- [ ] Result:

## O3-03 (P1): The plan step shows the granted plan, with nothing to choose
1. As the personal account, reload /connect

Expected: "Your plan": Mail Business, Complimentary, "Given by Sentire, until ...". Continue works.

- [ ] Result:

## O3-04 (P1): Refused domains
1. At step 1 try: mcrctas.com, mail.sentire.solutions, sentire.solutions, com.ph

Expected: each refused with its plain reason ("already connected", "shared domain", "Sentire's own", "enter your own domain").

- [ ] Result:

## O3-05 (P1): Prove the domain
1. Step 3 shows a TXT record. Click Check now before adding it
2. Owner adds the TXT record at GoDaddy; Check now (or wait up to 2 minutes)

Expected: 1. "record not found yet". 2. Moves to "Name your organization" with "verified". Nothing was added to the mail server before this.

- [ ] Result:

## O3-06 (P1): The organization is created; the registrant becomes Org Owner
1. Name it "UAT Org", Create organization
2. Step 5: before changing MX, Check now
3. Owner changes MX to mx.sentire.solutions and SPF; Check now
4. Step 6: address `owner`, a 12+ character password, Create mailbox and finish

Expected: 2. MX and SPF Missing, not live; mail to the domain still goes to its old provider. 3. "live". 4. Signed in as owner@<domain>, the Admin Console opens on "UAT Org": Org Owner, plan Mail Business with a Complimentary chip, the domain Live, Recent activity with the setup lines.

- [ ] Result:

## O3-07 (P1): Someone else cannot take the domain
1. As another personal account with its own grant, try the same domain

Expected: refused: "already connected to an organization on MailTide".

- [ ] Result:

## O3-08 (P1): Admin Console: an existing organization adds a domain with proof
1. As an Org Owner: Admin > Domains > Connect a domain, type a second spare domain
2. Check the TXT record before adding it, then after

Expected: 1. A TXT record to add (no records list, nothing on the mail server yet). 2. Waits, then "Add these records"; the domain appears in Domains as not live until MX and SPF point here.

- [ ] Result:

## O3-09 (P2): Platform lists
1. Platform > Organizations; Personal accounts

Expected: UAT Org with its domain, state and Org Owner; the grant shows "In use". Personal accounts list with status.

- [ ] Result:
