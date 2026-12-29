# UAT: MailTide 0.12.0, pin an email to the top (MTD-138)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.12.0). Production.
Mailbox: uat-settings@mailtide.sentire.solutions, already signed in. The tester never types a password.
Before starting: press Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac) once. Pin only test emails. Unpin everything at the end.
Mockup: Sentire Software/Postal and MailTide/MTD-138_Pin_to_Top_Mockup_2026-12-30.html

## Cases

- [ ] **PN-01 Pin from the row.** In Inbox, hover over an email that is not the newest. Click the pin icon. Expected: Delete, Star and Pin icons show on hover. The email moves into a "Pinned" group at the top with a filled orange pin. A note says "Pinned to the top of Inbox" with Undo.
- [ ] **PN-02 Undo.** Pin another email, then click Undo in the note. Expected: the email goes back to its place by date and shows once only.
- [ ] **PN-03 Right-click menu.** Right-click an email. Expected: Reply, Forward, Mark as read or unread, Star, Pin (Alt+P), Move to, Delete. Click Pin: it is pinned. Right-click it again: the menu says Unpin.
- [ ] **PN-04 Ribbon.** Open an email and click Pin in Home, Tags. Expected: it is pinned and the button now says Unpin.
- [ ] **PN-05 Keyboard.** With an email open, press Alt+P (Option+P on a Mac) twice. Expected: pinned, then unpinned.
- [ ] **PN-06 Several at once.** Tick two emails that are not pinned and press Alt+P. Expected: both are pinned and the note ends with "(2)".
- [ ] **PN-07 Order.** With three pinned emails of different dates, look at the group. Expected: newest first, a count beside "Pinned", and each email shows only once in the folder.
- [ ] **PN-08 Collapse is remembered.** Click the "Pinned" heading, then reload the page. Expected: the group stays collapsed. Click it again to open it.
- [ ] **PN-09 Older page.** In a folder with more than one page, go to page 2 and pin an email. Go back to page 1. Expected: it is in the Pinned group on page 1 and no longer on page 2. Needs a folder with more than 40 emails; otherwise mark Not tested.
- [ ] **PN-10 Survives a reload and another browser.** Reload the page, and open the same mailbox in another browser if one is already signed in. Expected: the same emails are pinned.
- [ ] **PN-11 Move keeps the pin.** Move a pinned email to Archive and open Archive. Expected: it is in Archive's Pinned group.
- [ ] **PN-12 Delete removes the pin.** Delete a pinned email and open Trash. Expected: it is in Trash and is not pinned.
- [ ] **PN-13 Search.** Search for a word found in a pinned and an unpinned email. Expected: results in normal order, no Pinned group, and the pinned email still shows its pin icon.
- [ ] **PN-14 Conversation.** Pin a conversation of two or more emails. Expected: the whole conversation is one row in Pinned. Unpin it: it leaves the group.
- [ ] **PN-15 Shared mailbox.** Pin an email in a shared mailbox, then have another member open that mailbox. Expected: they see the same pin. Needs a second member; otherwise mark Not tested.
- [ ] **PN-16 Right-click reply and forward.** Right-click an email and choose Reply, then Forward on another. Expected: each opens in its own tab with the right person and subject. Close both and delete the drafts.
- [ ] **PN-17 Esc.** Open an email, right-click a row, press Esc. Expected: only the menu closes; the email stays open.
