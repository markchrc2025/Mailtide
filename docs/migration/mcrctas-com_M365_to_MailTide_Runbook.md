# Runbook: move mcrctas.com from Microsoft 365 to MailTide

- **Owner decision:** 1 Dec 2026, move mcrctas.com off Microsoft 365 before the next Microsoft billing; drop every Microsoft service (SharePoint files already backed up by the owner).
- **Tracked in:** Sentire Projects MTD-75 (P4.7) and MTD-121 (cutover).
- **Rule:** DNS changes for mcrctas.com, mailbox creation that users will see, and the cancellation of Microsoft 365 each need the owner's explicit yes at the time.

## Current state (read 1 Dec 2026, 10:30 Manila, public DNS)

| Record | Value |
|---|---|
| NS | ns77.domaincontrol.com, ns78.domaincontrol.com (GoDaddy) |
| MX | 0 mcrctas-com.mail.protection.outlook.com |
| SPF (TXT @) | v=spf1 include:spf.protection.outlook.com -all |
| autodiscover | CNAME autodiscover.outlook.com |
| _dmarc | v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc_rua@onsecureserver.net; |
| DKIM selector1/selector2 | not published |

The owner exports the full GoDaddy zone to a file before step 5 (backup, as for sentire.solutions on 25 Nov).

## Why Microsoft Graph and not IMAP

Exchange Online refuses username-and-password sign-in over IMAP in every tenant (since October 2022). Copying over IMAP needs an app with IMAP.AccessAsApp plus Exchange Online PowerShell to grant it each mailbox. Microsoft Graph with application permissions needs only the Entra admin pages: one app, admin consent, a client secret. Graph gives each message as its original MIME file (`/users/{id}/messages/{id}/$value`), so nothing is reformatted. The same app reads calendars and contacts and lists the mailboxes.

## Steps

1. **Entra app (owner, about 15 minutes).** Name "MailTide migration", single tenant, Microsoft Graph application permissions Mail.Read, Calendars.Read, Contacts.Read, User.Read.All, MailboxSettings.Read, admin consent granted, one client secret (90 days). Tenant ID and client ID go to the build chat (they are not secret). The secret goes only into `/root/m365-migration.env` on the mail server, typed by the owner.
2. **Inventory (Claude, read only).** List mailboxes, aliases, shared mailboxes, folder sizes and item counts through Graph. Check free disk on the mail server against the total. Owner confirms which mailboxes move.
3. **Prepare MailTide (Claude, after the owner's yes).** Add mcrctas.com in mailcow and Postal; create the mailboxes and aliases with temporary passwords; DKIM keys for mailcow and Postal. Mail for mcrctas.com still goes to Microsoft, so nobody notices.
4. **First full copy (Claude).** Mail by folder (original MIME, read and flagged state kept, dates kept), then calendars (to the MailTide calendar) and contacts. Counts per folder compared with Microsoft's.
5. **Cutover (owner's yes, quiet hour).** GoDaddy: remove the Microsoft MX, SPF and autodiscover; add MX mx.sentire.solutions, SPF with mailcow and Postal, DKIM, autodiscover/autoconfig; DMARC kept. Test: Gmail to an mcrctas.com address delivered to MailTide; MailTide to Gmail passes SPF, DKIM, DMARC.
6. **Catch-up copy (Claude).** Copies only what arrived in Microsoft since step 4. Repeat once after 24 hours for mail still delivered there by servers with old DNS.
7. **People.** Each user signs in at mailtide.sentire.solutions, sets a new password, then adds the account in Outlook on phone and computer (steps per device in the user guide). Test on one phone first.
8. **Close Microsoft (owner).** After the owner confirms the counts and a week of normal mail: turn off recurring billing, delete the Entra app secret, then let the subscription end. Remove the domain from the tenant last.

## Not moved

Teams chats, OneDrive and SharePoint (owner has a backup), Microsoft Office desktop licences, rules made in Outlook (recreated by hand), and Outlook signatures (recreated in MailTide Settings > Signatures).
