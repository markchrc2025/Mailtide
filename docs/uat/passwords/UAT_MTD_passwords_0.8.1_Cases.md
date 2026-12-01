# UAT: MailTide 0.8.1, passwords (MTD-123)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.8.1).
Production. The owner signs in himself; the tester never types a password. Ask the owner before any case that changes data.
Test mailboxes: a throwaway mailbox in an organization the owner controls (for example uat-pw@mailtide.sentire.solutions, created by the owner in the Admin Console). Never the owner's real mailbox, unless the owner says so.

Rules under test:
- A temporary password (set by an admin or by Sentire) must be replaced at first sign-in. The mailbox, calendar and contacts stay closed until it is.
- Anyone signed in can change their own password in Settings, Account, Password.
- New passwords: at least 12 characters, at most 128, different from the current one, typed twice the same.

## Cases

- [ ] **PW-01 Admin-created mailbox is temporary.** Admin Console, Mailboxes, Add mailbox with a typed 12+ character password. Sign in as that mailbox in a private window. Expected: the "Set your own password" screen opens, showing the mailbox address and the organization name. The mail list does not show.
- [ ] **PW-02 Mailbox stays closed.** While on the screen from PW-01, open /mail, /calendar and /contacts in the address bar. Expected: each goes back to the "Set your own password" screen.
- [ ] **PW-03 Rules shown live.** On that screen, type 8 characters, then 12, then a different second copy, then the same. Expected: the three rules tick green only when met; "Save and open my mailbox" with a rule unmet shows "Check the password rules below." and saves nothing.
- [ ] **PW-04 Temporary password refused as the new one.** Type the temporary password in both fields. Expected: "Choose a password different from your current one." Nothing saved.
- [ ] **PW-05 Save and open.** Type a new 12+ character password twice and save. Expected: the mailbox opens. Sign out and sign in with the new password: the mailbox opens directly, no screen. The old password is refused.
- [ ] **PW-06 Sign out from the screen.** Repeat PW-01 with a second mailbox, then click "Sign out" on the screen. Expected: back on the sign-in page; signing in again shows the screen again.
- [ ] **PW-07 Admin reset password.** Admin Console, Mailboxes, Reset password on the PW-01 mailbox. Sign in with the temporary password shown. Expected: the "Set your own password" screen.
- [ ] **PW-08 Admin types a new password.** Admin Console, edit the mailbox and type a new password (12+). Sign in with it. Expected: the "Set your own password" screen.
- [ ] **PW-09 Admin password under 12 refused.** Add mailbox with an 11-character password. Expected: "The password needs at least 12 characters." Nothing created.
- [ ] **PW-10 Settings page exists.** Signed in normally, open Settings. Expected: under Account there is "Password" with "Change your password", Current password, New password, Type it again.
- [ ] **PW-11 Wrong current password.** Enter a wrong current password and a valid new one. Expected: "That current password is not right." Nothing changed (sign in with the old password still works).
- [ ] **PW-12 Change own password.** Enter the right current password and a valid new one twice. Expected: green note "Password changed. Update it on your phone and in Outlook." The person stays signed in (open another folder: it loads). Sign out, sign in with the new password: works; the old one is refused.
- [ ] **PW-13 Guessing brake.** Enter a wrong current password 6 times within 10 minutes. Expected: from the 6th try, "Too many attempts. Wait 10 minutes and try again."
- [ ] **PW-14 Invitation.** Invite a member with a new mailbox; open the invitation link; choose a 12+ character password. Sign in with it. Expected: the mailbox opens directly (no "Set your own password" screen). An 11-character password on the invitation page is refused with "Choose a password of at least 12 characters."
- [ ] **PW-15 Audit.** Admin Console, Audit. Expected: lines "Temporary password replaced by the user" (PW-05) and "Password changed by the user" (PW-12), with no password in them.
- [ ] **PW-16 Phone keeps working after a change.** (Needs the owner's phone.) After PW-12, the phone's mail app asks for the new password at its next sync and works with it. Mark Not tested (needs a human) if no phone is available.

## Not changed
Sign-up, Connect your domain and shared mailboxes are not marked temporary: the person chose the password, or no person signs in to the mailbox.
