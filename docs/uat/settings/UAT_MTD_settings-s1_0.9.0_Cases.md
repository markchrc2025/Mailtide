# UAT: MailTide 0.9.0, Settings Stage 1 (MTD-124)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.9.0).
Production. The owner signs in himself; the tester never types a password. Settings changes are the tester's own and may be changed back at the end (record what was changed).
Reference: the approved mockup, Project file "Postal and MailTide/MTD-124_Settings_like_Outlook_Mockup_2026-12-01.html".

## The window
- [ ] **ST-01 Opens.** The gear in the top bar opens Settings on Account, Email account. The ribbon's Settings button opens Mail, Message list.
- [ ] **ST-02 Layout.** Left column: "Settings", a search box, then Account, General, Mail, Calendar, each with a simple line icon (no emojis). The chosen section shows a filled orange icon and an orange bar. Middle column lists that section's pages. No scroll bars are visible anywhere in the window (scrolling with the trackpad or wheel still works).
- [ ] **ST-03 Pages listed.** Account: Email account, Password, Shared with me, Signatures, Your domains. General: Language and time, Appearance, Accessibility. Mail: Message list, Folder pane. Calendar: View.
- [ ] **ST-04 Search.** Type "pass": the middle column shows "Password (Account)". Click it: the Password page opens and the search clears. Type "zzz": "No settings match."
- [ ] **ST-05 Close.** The X, the Esc key and a click outside the window close it. An email being written stays open underneath.
- [ ] **ST-06 Dropdowns.** Every dropdown in Settings is MailTide's own (not the browser's grey list).

## Account
- [ ] **ST-10 Email account.** Shows the mailbox address, the organization (or "Personal account") and the plan, and the shared mailboxes you can open.
- [ ] **ST-11 Password.** The 0.8.1 Change your password page works here (wrong current password refused; change works; still signed in).
- [ ] **ST-12 Shared with me.** Lists each shared mailbox with its name and your access (Read, Read and send as, Full access), or "No mailboxes are shared with you yet."
- [ ] **ST-13 Signatures and Your domains.** Same pages as before, working.

## General
- [ ] **ST-20 Date format.** Change to 2026-12-01 style. Emails older than this year in the list, and the date in the reading pane header, use it.
- [ ] **ST-21 Time format.** Change to 24-hour. Today's emails in the list show 13:05 style times.
- [ ] **ST-22 Time zone.** Change to (UTC+09:00) Tokyo. Today's email times move one hour later. Change back to Manila.
- [ ] **ST-23 Ribbon.** Appearance, choose Simplified ribbon: the ribbon becomes one line at once. Choose Tall again: back to big buttons.
- [ ] **ST-24 Keyboard shortcuts off.** Accessibility, turn off "Use keyboard shortcuts". Close Settings; press c: no new email opens. Turn it back on; c opens a new email.

## Mail
- [ ] **ST-30 Conversations.** Message list, "Do not group messages": replies show as separate rows. The ribbon's Conversations button shows the same state, and pressing it changes the setting.
- [ ] **ST-31 Preview text off.** The line of text under each subject disappears. "1 line" brings it back.
- [ ] **ST-32 Date headers off.** Today, Yesterday and the other headers disappear; the list is one plain list. On again: they come back.
- [ ] **ST-33 Favourites off.** Folder pane, "Show favourites" off: the Favorites group at the top of the folder pane disappears.
- [ ] **ST-34 Folder pane closed by default.** Turn off "Keep the folder pane open by default", reload the page: the folder pane starts closed. Turn on again.

## Calendar
- [ ] **ST-40 First day of week.** View, Monday. Open Calendar: Week and Month views and the small month start on Monday, with the day names in that order. Back to Sunday.
- [ ] **ST-41 Open the calendar in.** Choose Month, reload Calendar: it opens in Month view.

## Settings follow you
- [ ] **ST-50 Another browser.** Change two settings, then sign in from another browser (or a private window): the same settings apply there.
- [ ] **ST-51 Old settings kept.** A browser that had Conversations off or the one-line ribbon before 0.9.0 keeps them after the update.
