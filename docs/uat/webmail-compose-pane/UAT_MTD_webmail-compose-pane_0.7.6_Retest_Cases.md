# UAT cases: MailTide webmail 0.7.6 retest (MTD-113): importance read back (MTD-119, MTD-120)

- **Product:** MailTide web app (Sentire Mail)
- **Project key:** MTD
- **Process:** Writing an email in the reading pane (retest of the two failures of the 0.7.5 retest)
- **Build:** webmail 0.7.6 (Help tab of the ribbon and https://mailtide.sentire.solutions/api/health)
- **Commit:** markchrc2025/Mailtide branch mailtide-webmail, commit bd77cb8 "MailTide Web 0.7.6" (folder webmail)
- **Environment:** Production, https://mailtide.sentire.solutions (Dokploy app MailTide Web)
- **Test accounts:** CRCanlubo@sentire.solutions (Org Owner). The owner signs in; the tester never types a password.
- **Test data setup:** The default signature for new emails from the earlier runs. "UAT options" of 30 Nov in the Owner's Inbox (sent with High importance) is used in R-06 step 5.
- **Out of scope:** Everything else: all other cases passed on 0.7.4 or 0.7.5.
- **Known issues:** A Quote line in a saved draft keeps its look when the draft is opened again, but the Quote button no longer switches it off. Bcc of a saved draft is not restored.
- **UAT task:** MTD-113. R-04 is the retest of MTD-120, R-06 of MTD-119.
- **Prepared by:** Claude (claude.ai build chat), 2026-12-01

Workbook in the repo: `docs/uat/webmail-compose-pane/UAT_MTD_webmail-compose-pane_0.7.6_Retest.xlsx`

2 cases, both failed on 0.7.5 and keep their IDs.

## R-04 (Drafts, P3): A reopened draft keeps importance, plain text and the line above the signature (observation 4)

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions; a default signature for new emails is set
- Test data: Subjects "UAT R04 high", "UAT R04 plain"
- Side effects: Creates and discards 2 drafts

**Steps**

1. New email, subject "UAT R04 high". Message tab > High importance. Close the tab with its X
2. Open Drafts and open "UAT R04 high"
3. New email, subject "UAT R04 plain". Options tab > Switch to plain text > Switch. Type "Hello" on the first line. Close the tab
4. Open Drafts and open "UAT R04 plain"
5. Discard both drafts

**Expected**

1. The draft is saved
2. The draft opens with High importance pressed and "High importance" shown next to the address lines; the empty line above the signature is still there
3. The draft is saved
4. The draft opens in plain text with the same lines as before closing ("Plain text" shown, formatting buttons greyed); "Hello", an empty line, then the signature
5. Both are gone from Drafts

- [ ] Result:

## R-06 (Reader, P3): The reader shows the importance of an email (observation 6)

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions
- Test data: Subjects "UAT R06 high", "UAT R06 low"
- Side effects: Sends 2 emails to the Owner

**Steps**

1. New email to CRCanlubo@sentire.solutions, subject "UAT R06 high", Message tab > High importance, Send
2. Same with subject "UAT R06 low" and Low importance
3. Open each in Inbox
4. Open any email sent without importance
5. Open "UAT options" of 30 Nov (sent with High importance before 0.7.6)

**Expected**

1 and 2. Both are sent
3. "UAT R06 high" shows a red "High importance" mark next to the date; "UAT R06 low" shows a blue "Low importance" mark
4. No mark
5. A red "High importance" mark: emails sent before 0.7.6 show their importance too

- [ ] Result:
