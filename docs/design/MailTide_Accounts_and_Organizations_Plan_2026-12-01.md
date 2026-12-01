# MailTide: personal accounts and organizations (structural analysis and build plan)

- **Date:** 1 Dec 2026
- **Status:** idea and look approved by the owner (1 Dec 2026, 14:33). Mockup: https://claude.ai/artifact/XE1YiY15MHoLUZXMDecSKV (13 screens). Building and deploying each phase still need the owner's separate yes. Nothing built or deployed.
- **Owner's idea (1 Dec):** a person who signs up is, by default, a simple user with a free mailbox on the shared domain. They can connect their own domain, and connecting a domain creates an organization for them, with them as its Org Owner. Not every registrant is an organization.
- **Changes to the current design:** FR-36 says "one mailbox per organization on the Free plan", which makes every free user an organization of one. This plan replaces that with personal accounts that are not organizations. The rule "the first person to register an organization is its Org Owner" (owner, 1 Dec) becomes: **the person who connects and verifies a domain is the Org Owner of the organization it creates.**
- **Related:** 01_Build_Plan (P3A accounts and paywall, P4 customer domains), 03_System_Design (FR-36 to FR-64), Spike S-6 (Sentire Cloud gaps), MTD-121 (mcrctas.com move), MTD-122 (owner rule).

## 1. Structure

### 1.1 The things in the system

| Thing | What it is | Belongs to |
|---|---|---|
| **Account** | A person who signs in (later: their Sentire Account) | Nobody; it is the person |
| **Personal mailbox** | The free mailbox an account gets on the shared domain, for example `ana@mail.sentire.solutions` | One account. Not part of any organization |
| **Organization** | A company or team. Exists only because a domain was connected (or because the Platform Owner created it, for example a migration) | Its members |
| **Domain** | A domain the organization owns, for example `mcrctas.com` | Exactly one organization, once verified |
| **Membership** | An account's role in an organization: Org Owner, Org Admin, Billing Manager, Developer, Member | Account plus organization |
| **Organization mailbox** | A mailbox on one of the organization's domains | The organization; used by a member |
| **Shared mailbox** | A mailbox several members open, for example `support@` | The organization |
| **Shared domain** | Sentire's domain for personal mailboxes (`mail.sentire.solutions`, later `sentiremail.com`) | Sentire, but **not** an organization anyone joins |

### 1.2 The rules

1. Signing up creates an account and a personal mailbox. It never creates an organization.
2. Only connecting a domain creates an organization, and the person who connects it and proves they control it becomes its Org Owner.
3. A domain belongs to at most one organization. A domain already on the platform, a Sentire domain or a shared domain cannot be connected.
4. Proof of control is a DNS TXT record (`mailtide-verify=<token>`) on the domain. Without it the domain stays Pending and nothing is created in the mail server for it. **First to verify wins**, not first to type the domain.
5. A personal account sees only its own mailbox, contacts and the people it has written to. It never sees other personal users or any organization's directory.
6. An account can have a personal mailbox and belong to one or more organizations at the same time. MailTide shows an organization switcher when there is more than one.
7. An organization always has at least one Org Owner (FR-44). The Org Owner can transfer ownership; the last owner cannot leave.
8. Connecting a domain needs the Own domain entitlement: a paid Mail plan, or a Complimentary plan. **Complimentary is granted only by the Platform Owner** (owner, 1 Dec 2026), from the platform admin, to a chosen account or organization (P3A.6). Customers never choose or request it; the plan step shows paid plans only, or, when a grant already exists, the granted plan as a fact with nothing to choose.
9. Organizations created by the Platform Owner (migrations such as MCRC) name their Org Owner explicitly, with an audit line, instead of waiting for a sign-in.

### 1.3 How the account and the organization relate

```
Account (person)
 ├── Personal mailbox  ana@mail.sentire.solutions      (Free plan, on the account)
 └── Memberships
      ├── MCRC Tax and Accounting Services  (Org Owner)
      │     ├── Domain mcrctas.com           (Live)
      │     ├── Mailbox christian.canlubo@mcrctas.com
      │     └── Shared mailbox support@mcrctas.com
      └── Another company  (Member)
```

### 1.4 Domain lifecycle

| State | Meaning | What exists |
|---|---|---|
| Pending verification | Domain typed in; TXT record not seen yet | A database row only. Expires after 7 days |
| Verified | TXT record seen; organization created, registrant is Org Owner | Organization; domain added in mailcow (inactive for receiving) and Postal |
| DNS in progress | MX, SPF, DKIM, DMARC being added by the customer | Record checklist with OK, Missing or Wrong (FR-26) |
| Live | MX points to MailTide; mail flows | Mailboxes in use |
| Suspended | Unpaid or abuse (Sentire Cloud states, Spike S-6 gap 4) | Receive-only, then closed |
| Released | Organization deleted or domain removed; kept 30 days, then freed | Nothing; the domain can be verified again |

### 1.5 Where each part lives

| Part | Today | Target |
|---|---|---|
| Account, sign-in | Mailbox address and password, checked against the mail server | Sentire Account (P3A.7); mailbox access through a MailTide-only credential (S-6 gap 3) |
| Organization, memberships, roles | Worked out from the domain name (`orgOf`), roles table keyed by organization **name**, owners from `ADMIN_EMAILS` | Organizations table with ids, kind and status; roles keyed by organization **id**; later Sentire Cloud |
| Domain ownership | None; domains are added by hand on the server | `org_domains` table with state, verify token and verified time |
| Mail objects | mailcow domains and mailboxes | Same, created by MailTide through the mailcow API after verification |
| Sending | Postal domain per mail domain | Same, created after verification |
| Billing, plans | Not live (Sentire Cloud P3A) | Free plan on the account; paid or Complimentary Mail plan on the organization |

## 2. What in today's code conflicts with this

1. **The shared domains are inside the Sentire organization.** `orgOf` lists `mail.sentire.solutions` and `mailtide.sentire.solutions` as Sentire Solutions domains. A personal user on the shared domain would count as a Sentire Member. Recipient suggestions (`/api/recipients`, source "org") list every mailbox on the organization's domains, so a free user would see all Sentire staff mailboxes and every other free user. **This must be fixed before any public sign-up.**
2. **Organizations have no identity of their own.** They are a name worked out from the domain, so an organization cannot exist before its domain is live, cannot have two domains unless they are hard-coded, and cannot be renamed safely (roles are keyed by name).
3. **Owners come from an environment setting** (`ADMIN_EMAILS`), which is a platform setting, not a per-organization fact.
4. **The 0.7.7 rule (first sign-in becomes owner)** fits this model only for organizations created without a registrant. It is parked on the local branch `wip/owner-rule-0.7.7` and is not deployed. Recommended: do not ship it; replace it with rule 2 (registrant is owner) and rule 9 (named by the Platform Owner).
5. **Free plan and Sentire Cloud.** Cloud has no free tier and puts subscriptions on organizations (S-6 gap 2). A personal account with no organization needs a free plan that is attached to the account, or a hidden personal record in Cloud. Recommended: in MailTide, a personal account with no subscription gets the Free plan limits; Cloud stays organization-only.

## 3. Build plan

Each phase ships with its UAT case file, is tracked in Sentire Projects (MTD), and goes to production only with the owner's yes. Estimates are build time in this chat, not counting the owner's reviews or DNS waiting.

### O0 MCRC now, without the new model (estimate 1 h)

**Goal:** finish the mcrctas.com move (MTD-121) without waiting for O1 to O4.

| # | Task | Done when |
|---|---|---|
| O0.1 | Put mcrctas.com and mail.mcrctas.com in their own organization, "MCRC Tax and Accounting Services" (domain list in `orgOf`) | christian.canlubo@mcrctas.com is in MCRC, not Sentire |
| O0.2 | Name the Org Owner explicitly (rule 9): one roles row for christian.canlubo@mcrctas.com, Org Owner, with an audit line "Named Org Owner by the Platform Owner" | Admin opens for MCRC on first sign-in |
| O0.3 | Drop the first-sign-in rule from 0.7.7 | Nobody else can become owner by signing in |

**UAT:** short case file, 3 cases (MCRC owner, organizations apart, Sentire unchanged).

### O1 Organizations as real records (estimate 6 h)

**Goal:** an organization exists on its own, with an id, a kind and domains.

| # | Task | Done when |
|---|---|---|
| O1.1 | Tables: `organizations (id, name, status, created_by, created_at)`, `org_domains (domain, org_id, state, verify_token, verified_at, released_at)`; roles keyed by `org_id` | Migration runs on a copy of production data |
| O1.2 | Move today's data: Sentire Solutions (sentire.solutions), MCRC (mcrctas.com, mail.mcrctas.com); roles, shared mailboxes, signatures, audit rows re-keyed | Row counts match before and after |
| O1.3 | `orgOf` reads the database (cached 60 s); shared domains return "no organization" | A shared-domain user has no organization |
| O1.4 | Recipient suggestions: organization directory only for members of an organization; personal users get contacts and people they wrote to | Free user sees no other users |
| O1.5 | Platform Owner and Platform Admin from a staff table instead of `ADMIN_EMAILS` | Owner keeps every platform power |
| O1.6 | Admin Console Home, Plan and billing card: show the organization's real plan. Today it says "Complimentary, No paywall" for every organization; Complimentary may show only when the Platform Owner granted it | Card matches the organization's plan |

**UAT:** `docs/uat/organizations/UAT_MTD_organizations_<build>.xlsx`.

### O2 Personal accounts on the shared domain (estimate 8 h)

**Goal:** anyone can sign up for a free mailbox; it is not an organization. Covers FR-36 to FR-39 with rule 1.

| # | Task | Done when |
|---|---|---|
| O2.1 | Sign-up page: name, address on the shared domain, password, recovery email; reserved names (FR-38); one sign-up per recovery email; rate limits per visitor | Mailbox created with Free limits (5 GB, 50 per hour, 200 per day) |
| O2.2 | Recovery email confirmed by a link before the mailbox can send | Unconfirmed account can receive only |
| O2.3 | Personal home: no Admin entry; Settings has "Connect your domain" | Checked per role |
| O2.4 | Abuse guard: new free accounts start at 20 sends per day for 7 days; Platform Admin can suspend | Limits visible in the admin page |

**Depends on:** the shared domain decision (section 4, decision 2). **UAT:** `docs/uat/personal-accounts/UAT_MTD_personal-accounts_<build>.xlsx`.

### O3 Connect your domain, which creates the organization (estimate 12 h; replaces P4.2, P4.3)

**Goal:** a personal user connects a domain and becomes Org Owner of the new organization.

| # | Task | Done when |
|---|---|---|
| O3.1 | Step 1, domain: refuses domains on the platform, Sentire domains, shared domains, public-suffix entries; shows the price or Complimentary request | Each refusal has a plain message |
| O3.2 | Step 2, plan: paid Mail plans with Maya checkout (P3A.4). If the Platform Owner has already granted this account a Complimentary plan, the step shows that plan, its end date and "nothing to pay" instead; there is no request or Complimentary option anywhere for customers. Until P3A bills, only accounts the Platform Owner has granted can finish the wizard | A customer without a grant cannot get past the plan step without paying; no customer screen offers Complimentary |
| O3.2a | Platform admin: "Grant Complimentary plan" to an account (by address) or organization, with plan, end date and reason, audited (FR P3A.6) | Only the Platform Owner can grant; Platform Admin is refused |
| O3.3 | Step 3, proof: TXT record `mailtide-verify=<token>` with GoDaddy steps; checker every 2 minutes for 7 days, and a "Check now" button | First to verify wins; second gets "already connected" |
| O3.4 | Step 4, organization: name it; registrant becomes Org Owner; domain added in mailcow (receiving off until Live) and Postal; DKIM keys created | Audit: "Created the organization by connecting <domain>" |
| O3.5 | Step 5, DNS: the record list (MX, SPF include `spf.sentire.solutions`, two DKIM, DMARC, autodiscover) with OK, Missing, Wrong (FR-25, FR-26); domain goes Live when MX and SPF are OK | Live state shown; receiving switched on |
| O3.6 | Step 6, first mailbox: the owner picks their address on the new domain; their personal mailbox stays as it is. Finishing opens the existing **Admin Console** Home for the new organization: an Org Owner is an admin, so there is no separate set-up page. Home shows the usual cards (Domains, Users and roles, Mailboxes, Shared mailboxes, Plan and billing, Recent activity) and a one-line notice while DNS records are still missing | Switcher shows Personal and the organization; Admin Console opens on the new organization |
| O3.7 | Optional migration from Microsoft 365 or Google (the MTD-75 tool, run by the Platform Admin) | Offered, not automatic |

**UAT:** `docs/uat/connect-domain/UAT_MTD_connect-domain_<build>.xlsx`.

### O4 Organization life (estimate 6 h)

| # | Task | Done when |
|---|---|---|
| O4.1 | Invite members (existing invites, keyed by org id); invited person gets an organization mailbox or links an existing account | Works for both |
| O4.2 | Transfer ownership; last-owner rule (FR-44) | Last owner cannot leave |
| O4.3 | Leave an organization; personal mailbox untouched | Checked |
| O4.4 | Delete an organization: mailboxes export window 30 days, then domain Released | Domain can be connected again after 30 days |
| O4.5 | Domain disputes: Platform Admin can move a domain to the organization that proves control now (new TXT), with audit | Checked |

**UAT:** `docs/uat/organization-life/UAT_MTD_organization-life_<build>.xlsx`.

### O5 Sentire Cloud alignment (inside P3A)

Organizations, memberships and subscriptions move to Sentire Cloud; MailTide keeps its tables as a cache keyed by Cloud ids. Personal accounts stay MailTide-side with the Free plan until Cloud decides on a free tier (S-6 gap 2).

### Order and total

O0 (now, for MCRC) → O1 → O2 and O3 (can run in either order; O3 first if paying customers come before free users) → O4 → O5 with P3A. About 33 hours of build after O0, plus UAT runs.

## 4. Decisions for the owner

1. **Ship O0 for MCRC instead of 0.7.7?** Recommended: yes. It names you Org Owner of MCRC directly and keeps the first-sign-in rule out of production.
2. **Which shared domain do personal users get?** You wrote `user@mailtide.sentire.solutions`; the current design says `mail.sentire.solutions` now and `sentiremail.com` once registered, with `mailtide.sentire.solutions` kept as the demo and test domain. Recommended: register a short separate domain (for example `sentiremail.com`) before public sign-up, so free users' reputation never touches Sentire's own domains.
3. **Does connecting a domain keep the personal mailbox?** Recommended: yes, keep it and add the switcher; the person can delete it later.
4. **Proof of domain control by TXT record before anything is created?** Recommended: yes; without it anyone could claim someone else's domain.
5. **Before Sentire Cloud bills, how do organizations get the Own domain entitlement?** Decided by the owner (1 Dec): Complimentary is granted only by the Platform Owner, never chosen or requested by customers. Until billing is live, only accounts you grant can connect a domain.
6. **Start with O1 after the MCRC move?** Recommended: yes; O2 and O3 both depend on it, and it fixes the directory leak in section 2, item 1.
