# UAT: Message details (who an email went to), MailTide Web 0.11.2

Issue: MTD-130. Mockup: Project, Postal and MailTide/MTD-130_Message_Details_Mockup_2026-12-02.html.
Environment: https://mailtide.sentire.solutions (production). Check /api/health shows build 0.11.2 first.
Accounts: uat-settings@mailtide.sentire.solutions in the built-in browser (owner signs in if asked). Outside sender: mcrc.business.solutions@gmail.com.
Rules: test, don't fix. Send only to the addresses named here.

## Setup

- [ ] **MD-00 Test emails.** From Gmail mcrc.business.solutions@gmail.com send to uat-settings@mailtide.sentire.solutions with Cc demo@mailtide.sentire.solutions and Cc crcanlubo@sentire.solutions, subject "UAT 0.11.2 MD cc". From uat-settings@ in MailTide send to demo@mailtide.sentire.solutions with Bcc mcrc.business.solutions@gmail.com, subject "UAT 0.11.2 MD bcc".

## Cases

- [ ] **MD-01 Folded line.** Open "UAT 0.11.2 MD cc" in uat-settings@. Expected: under the sender's name one line "To: me   Cc: demo, crcanlubo" (names or the part before @; "+N" only once more than 3 people), with a down arrow. No sender address in that line.
- [ ] **MD-02 Open the details.** Click the line. Expected: it reads "Hide details" with an up arrow; below it rows From (Gmail address), To (me, shown as "me" with the address, orange edge), Cc (both Cc addresses), Date in full ("Wednesday, 2 December 2026, 4:30 PM" style, in the chosen time zone and clock). No Bcc row, no Reply to row, no Delivered to row.
- [ ] **MD-03 Close the details.** Click "Hide details". Expected: back to the folded line.
- [ ] **MD-04 Bcc on sent mail.** Open Sent, "UAT 0.11.2 MD bcc", open the details. Expected: a Bcc row with mcrc.business.solutions@gmail.com.
- [ ] **MD-05 Bcc not shown to others.** In Gmail, open "UAT 0.11.2 MD bcc". Expected (Gmail's own view): delivered; nothing to check in MailTide. Then in demo@ (if signed in) open it: no Bcc row.
- [ ] **MD-06 Delivered to (forwarded).** In crcanlubo@sentire.solutions, open the forwarded "UAT 0.11.0 S3-01 S3-05 two" from this morning, open the details. Expected: To shows uat-settings, and a "Delivered to" row: "crcanlubo@sentire.solutions (forwarded from uat-settings@mailtide.sentire.solutions)". Needs crcanlubo@ signed in: owner, or Not tested.
- [ ] **MD-07 Person menu.** In the details, click the Gmail address. Expected: a MailTide menu (not a browser popup) with Send email, Copy address, Add to contacts. Esc and a click elsewhere close it.
- [ ] **MD-08 Send email.** Choose Send email. Expected: a new email opens with that address in To. Discard it.
- [ ] **MD-09 Copy address.** Choose Copy address. Expected: "Copied mcrc.business.solutions@gmail.com." under the details; pasting into the search box shows the address. Clear the search.
- [ ] **MD-10 Add to contacts.** Choose Add to contacts. Expected: "Added ... to your contacts."; People shows the contact; opening the menu again no longer offers Add to contacts. Delete the contact afterwards.
- [ ] **MD-11 Me has no Add to contacts.** Click "me". Expected: Send email and Copy address only.
- [ ] **MD-12 Conversation.** In a conversation with two or more emails, each email has its own line and details; opening one does not open the others.
- [ ] **MD-13 Narrow window and keyboard.** At about 700 px wide the rows wrap, no overflow. Tab reaches the line; Enter opens and closes it; Tab reaches each person; Enter opens the menu.
- [ ] **MD-14 Regression.** Opening emails does not crash (MTD-125); Reply, Reply all, Forward still work from the same email.

## Cleanup

Delete the test contact. Leave the test emails; list them in the results file.
