# UAT: MailTide 0.10.0, Settings Stages 2 to 4 (MTD-124)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.10.0). Run the Stage 1 cases (UAT_MTD_settings-s1_0.9.0_Cases.md) first; they all apply to 0.10.0.
Production. The owner signs in himself; the tester never types a password. Use a throwaway test mailbox for anything that changes the mail server (automatic replies, forwarding, rules, junk, POP, emptying a folder), never the owner's real mailbox. Undo every server setting at the end and list what was changed.

## Menu
- [ ] **S2-01 Pages.** Account: Email account, Password, Shared with me, Automatic replies, Signatures, Categories, Storage, Your domains. General: Language and time, Appearance, Notifications, Accessibility, Privacy and data. Mail: Message list, Reading pane, Folder pane, Compose, Templates, Rules, Conditional formatting, Junk email, Sync email, Message handling, Forwarding. Calendar: View, Events and invitations, Work hours. People: View (with a line icon of two people).

## Stage 2: app settings
- [ ] **S2-10 New-mail alert.** Notifications, Alert. Send the test mailbox an email from another account: within a minute a note "You have a new email." appears in MailTide.
- [ ] **S2-11 Browser notification.** Choose Browser: the browser asks for permission (allow it). Switch to another tab and send another email: a system notification appears. If permission is refused, the page says so.
- [ ] **S2-12 Sound.** Turn on "Play a sound for new email"; a short tone plays when new email arrives.
- [ ] **S2-13 Suggestions.** Privacy and data, turn off "Suggest people I've emailed before". In a new email, type part of an address you emailed but who is not a contact: it is no longer suggested. Turn on again.
- [ ] **S2-14 Conversation order.** Reading pane, "Newest on bottom": open a conversation; the oldest email is first and the newest last (and open). The line reads "oldest first".
- [ ] **S2-15 After moving or deleting.** "Open the next item": open an email, archive it; the next one opens. "Open the previous item": the one above opens. "Return to the message list": nothing opens.
- [ ] **S2-16 Always show Bcc.** Compose, on: a new email shows the Bcc line at once.
- [ ] **S2-17 Undo send.** Compose, Undo send 10 seconds. Send an email: "Sending in 10 s" with Undo shows; click Undo: the email stays open and is not sent (check the recipient). Send again and wait: it goes after 10 seconds.
- [ ] **S2-18 Missing attachment.** With the warning on, write "please see attached" with nothing attached and press Send: "Send without an attachment?" appears; Cancel keeps the email open.
- [ ] **S2-19 Mark as read after 5 seconds.** Message handling, after 5 seconds: open an unread email, it stays bold; after 5 seconds it becomes read. Open another unread email and leave it within 5 seconds: it stays unread.
- [ ] **S2-20 Don't mark as read.** "Don't mark emails as read by themselves": opening an unread email leaves it unread (also after reload).
- [ ] **S2-21 Empty Trash at sign-out.** On the test mailbox, with something in Trash, turn it on and sign out, then sign in: Trash is empty.
- [ ] **S2-22 Conditional formatting.** Add "From includes <a sender in the list>" in red: that sender's rows get a red edge and red subject. Remove the rule: back to normal.
- [ ] **S2-23 Default reminder.** Events and invitations, 30 minutes before. In Calendar, New event: the reminder shows 30 minutes before.
- [ ] **S2-24 Work hours.** Work hours, tick Mon to Sat, start 9:00 AM. Calendar, Work week: Monday to Saturday show; the time grid opens near 8 to 9 AM. At least one day must stay ticked.
- [ ] **S2-25 Name order.** People, "Last name first": in Contacts, a contact with first and last name shows as "Last, First" and the list is sorted that way.

## Stage 3: mail server settings (test mailbox only)
- [ ] **S3-01 Automatic reply.** Automatic replies on, outside the organization on, message "Away test", Save: "Saved. The mail server uses it from now on." Send from an outside address: the reply "Away test" comes back once (a second email the same day gets no second reply).
- [ ] **S3-02 Inside organization only.** Turn "Send replies outside my organization" off, Save; an outside sender gets no reply (wait for the next day or use a new outside sender).
- [ ] **S3-03 Dates.** Turn on the time period with a start date tomorrow: Save, then email from outside: no reply. End before start: "Choose a start date on or before the end date."
- [ ] **S3-04 Empty message refused.** Turn on with an empty message: "Write the automatic reply message."
- [ ] **S3-05 Forwarding.** Enable forwarding to an address you control, keep a copy on, Save. Email the test mailbox: it arrives in both places. Invalid address: "Enter the address to forward your email to."
- [ ] **S3-06 Rules.** Add rule "Test rule": Subject includes "uat-rule", Move to folder Archive, Mark as read, Stop processing. Save rule. Send an email with "uat-rule" in the subject: it lands in Archive, already read. Edit the rule, switch it off: the next such email stays in the Inbox. Delete the rule (asks first).
- [ ] **S3-07 Rules from the ribbon.** Home, Move group, Rules opens Settings on Rules.
- [ ] **S3-08 Junk level.** Junk email, Strict: Saved. Back to Standard: Saved.
- [ ] **S3-09 Safe and blocked senders.** Add "example.com" to Blocked: it shows as *@example.com. Remove it. A bad value ("not an address") is refused with a clear message.
- [ ] **S3-10 Block sender.** Open an email in the test mailbox, Home, Block sender, confirm: "Blocked <address>", the email moves to Junk, and the address shows in Junk email, Blocked. Remove it there afterwards.
- [ ] **S3-11 Sync email.** The table shows IMAP mx.sentire.solutions 993 SSL/TLS, SMTP 587 STARTTLS, POP 995 SSL/TLS and the username. Turn POP on: Saved; reload: still on. Turn it off again.
- [ ] **S3-12 All off.** Turn off automatic replies, forwarding and all rules and save: no MailTide filter is left on the mail server (the developer can check with get/filters).

## Stage 4
- [ ] **S4-01 Storage.** Shows the bar, "X used of Y (Z%)", and each folder with size and number of emails, biggest first.
- [ ] **S4-02 Empty a folder.** On the test mailbox, Empty on a folder with a few test emails: a red box asks to type the folder name; the Delete for good button stays off until the name matches; then the folder is empty and the numbers update.
- [ ] **S4-03 Categories page.** Six default categories with colours. Create "UAT category" in purple; edit its name; a duplicate name is refused; delete it.
- [ ] **S4-04 Categorize.** Select an email, Home, Categorize, Blue category: a blue square shows on its row and stays after reload. Categorize again shows "✓ Blue category"; choosing it removes it. "Clear categories" removes all. "Manage categories" opens the Categories page.
- [ ] **S4-05 Templates.** Templates, Add, subject "UAT template", text of two lines, Save template: it is listed with a preview. In a new email, Insert template, choose it: the subject fills in (if empty) and the text is inserted. Delete the template (asks first).
- [ ] **S4-06 Undo send** is covered by S2-17.

## Not in these stages
Quick Parts, Smart suggestions, Sweep, Quick steps, Search folders, Retention policies, Weather, Events from email, calendar Conditional formatting and calendar Accounts are not in the menu (built later).
