# UAT retest: MailTide Web 0.11.3 (MTD-132, MTD-133, MTD-134)

Environment: https://mailtide.sentire.solutions. Check /api/health shows build 0.11.3 first.
Accounts: uat-settings@ and demo@mailtide.sentire.solutions, both signed in on the built-in browser (Pick an account). Outside: mcrc.business.solutions@gmail.com.
Rules: test, don't fix; never type a password on production; send only to the addresses named here. Run label "UAT Retest 0.11.3 2026-12-02".

## MTD-132: Bcc on sent mail
- [ ] **R-01 Bcc row on a new sent email.** From uat-settings@ send to demo@mailtide.sentire.solutions with Bcc mcrc.business.solutions@gmail.com, subject "UAT 0.11.3 bcc". Open it in Sent, open the details. Expected: a Bcc row with the Gmail address; no "Delivered to" row.
- [ ] **R-02 Bcc stays hidden.** Open "UAT 0.11.3 bcc" in demo@ (switch account) and in Gmail. Expected: no Bcc row in demo@; Gmail's "to" shows only demo@ (Gmail may say "bcc: me" for itself, which is fine).
- [ ] **R-03 Older sent email.** Open "UAT 0.11.2 MD bcc" in Sent. Expected: no wrong "Delivered to" line (its Bcc was not saved at the time, so no Bcc row is expected).

## MTD-133: Esc on the person menu
- [ ] **R-04 Esc closes only the menu.** Open an email, open the details, click a person, press Esc. Expected: the menu closes; the email stays open with its details.
- [ ] **R-05 Esc still closes the email.** With no menu open, press Esc. Expected: the email closes (when keyboard shortcuts are on), as before.
- [ ] **R-06 Other menus.** Open the ribbon "Move to" dropdown, press Esc: only the dropdown closes. Open Settings, open any dropdown in it, press Esc: only the dropdown closes; a second Esc closes Settings.

## MTD-134: settings stay with their own account
- [ ] **R-07 No copying on switch.** On uat-settings@ set time format to 24-hour. Switch to demo@ via Pick an account. Expected: demo@ shows its own time format (12-hour), and its Settings page says 12-hour after a reload.
- [ ] **R-08 Back again.** Switch back to uat-settings@. Expected: 24-hour, as set. Then set uat-settings@ back to 12-hour.
- [ ] **R-09 Conversation order and date format.** Repeat R-07 with date format and conversation order (newest first or oldest first): no value moves from one account to the other.

## Cleanup
Set every changed setting back. List the test emails in the results file.
