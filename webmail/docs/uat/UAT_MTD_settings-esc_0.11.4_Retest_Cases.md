# UAT retest: MailTide Web 0.11.4 (MTD-135, Esc in Settings)

Environment: https://mailtide.sentire.solutions. Check /api/health shows build 0.11.4 first.
Account: uat-settings@mailtide.sentire.solutions in the built-in browser (already signed in). Never type a password on production.
Run label "UAT Retest 0.11.4 2026-12-02".

- [ ] **E-01 Esc closes only Settings.** Open an email, open Settings (gear), press Esc. Expected: Settings closes; the same email is still open.
- [ ] **E-02 Dropdown first.** Open an email, open Settings, open any dropdown (for example Time format), press Esc: only the dropdown closes. Press Esc again: Settings closes, the email stays open.
- [ ] **E-03 Signature editor.** Settings, Mail, Compose and reply (signatures), Add signature, press Esc. Expected: only the signature editor closes; Settings stays open. Esc again closes Settings; the email stays open.
- [ ] **E-04 Mail shortcut still works.** With Settings closed and an email open, press Esc. Expected: the email closes (keyboard shortcuts on).
- [ ] **E-05 Regression.** R-04 (Esc on the person menu closes only the menu) still passes.

Change nothing else; no test emails needed.
