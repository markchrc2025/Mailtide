# UAT: MailTide 0.11.0, Pick an account (MTD-116)

App: https://mailtide.sentire.solutions (check /api/health shows build 0.11.0).
Production. The owner signs in himself; the tester never types a password. Use test accounts (demo@, uat-settings@mailtide.sentire.solutions) plus one real account of the owner's if he agrees.
Reference: the approved mockup, Project file "Postal and MailTide/MTD-116_Account_Stacking_Mockup_2026-12-01.html".

- [ ] **PA-01 Switch account in the menu.** Account menu: the bottom row reads "Switch account" with "Add another account" (no other account yet). Clicking it opens Pick an account.
- [ ] **PA-02 Pick an account screen.** White card, MailTide mark, "Pick an account", one row per account with picture, name, address and "Signed in" or "Signed out", a ⋮ on each, and "Use another account" with a + at the bottom. The account in use has a grey background.
- [ ] **PA-03 Add another account.** Use another account: the page reads "Add another account" and "You stay signed in to your other accounts." Sign in a second account: its mailbox opens. Open Pick an account: both show "Signed in".
- [ ] **PA-04 Switch without a password.** Click the first account: its mailbox opens at once, no password asked. The account menu shows that account and "1 other signed in".
- [ ] **PA-05 Sign out of one.** Account menu, Sign out: the other signed-in account opens at once. Pick an account shows the first as "Signed out".
- [ ] **PA-06 Signed-out account.** Click the signed-out account: the sign-in page shows "← address" and "Enter password" with only the password box. "Pick another account" goes back. Signing in returns it to "Signed in".
- [ ] **PA-07 ⋮ menu.** On a signed-in account: Sign out and Forget this account. On a signed-out account: only Forget this account. Forget removes the row. Esc or a click elsewhere closes the menu.
- [ ] **PA-08 Opening MailTide signed out.** Sign out every account, then open https://mailtide.sentire.solutions: Pick an account shows (not the sign-in form), with all accounts Signed out. Forget all of them: the normal sign-in page shows.
- [ ] **PA-09 Password changed elsewhere.** Change one signed-in account's password in another browser, then click it in Pick an account: the password screen opens for it and it shows Signed out.
- [ ] **PA-10 Five at most.** With five accounts in the list, Use another account with a sixth: "This browser keeps up to 5 accounts. Forget one in Pick an account first."
- [ ] **PA-11 Rights follow the account in use.** Switch from an Org Owner account to a Member account: the Admin Console item and pages are refused for the Member; switching back gives them again.
- [ ] **PA-12 Temporary password.** Add an account that has a temporary password: the "Set your own password" screen opens for it, not the mailbox.
- [ ] **PA-13 Kept per browser.** A different browser (or private window) shows none of these accounts.
