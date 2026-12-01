# UAT cases: MailTide webmail 0.7.5 retest (MTD-113): phone tab strip, blocked access cases, observations from the 0.7.4 run

- **Product:** MailTide web app (Sentire Mail)
- **Project key:** MTD
- **Process:** Writing an email in the reading pane (retest after the 0.7.4 run of 30 Nov)
- **Build:** webmail 0.7.5 (Help tab of the ribbon and https://mailtide.sentire.solutions/api/health)
- **Commit:** markchrc2025/Mailtide branch mailtide-webmail, commit 79e3e9b "MailTide Web 0.7.5" (folder webmail)
- **Environment:** Production, https://mailtide.sentire.solutions (Dokploy app MailTide Web)
- **Test accounts:** CRCanlubo@sentire.solutions (Org Owner, Full access on Support). demo@mailtide.sentire.solutions as the mailbox that is not a member of Support (MTD-CP-019, MTD-CP-028 step 4). The owner signs in every mailbox; the tester never types a password. Do not leave a tab open on a mailbox whose sign-in fails.
- **Test data setup:** From the 0.7.4 run: signatures Full, Team, Support team; contact "UAT CP007 Contact". MTD-CP-028 steps 1 to 3 passed on 0.7.4 and are not rerun; only step 4 is. Send test emails only to CRCanlubo@sentire.solutions, support@sentire.solutions or christian.canlubo@mcrctas.com.
- **Out of scope:** Everything that passed on 0.7.4 except the regression check R-07. Observation 2 (font chosen with nothing selected is lost when a size is chosen next) is logged as Low and not fixed. Observation 1 (slow responses) is a separate performance task.
- **Known issues:** A Quote line in a saved draft keeps its look when the draft is opened again, but the Quote button no longer switches it off. Bcc of a saved draft is not restored.
- **UAT task:** MTD-113 (MTD-112). MTD-118 is the retest of MTD-CP-020.
- **Prepared by:** Claude (claude.ai build chat), 2026-12-01

Workbook in the repo: `docs/uat/webmail-compose-pane/UAT_MTD_webmail-compose-pane_0.7.5_Retest.xlsx`

8 cases. MTD-CP-020, 019 and 028 keep their IDs from the 0.7.4 run. R-03 to R-06 check the fixes for observations 3 to 6 of that run; R-07 is a short regression check.

## MTD-CP-020 (Regression, P2): Other ways to start an email, and phone width (retest of MTD-118)

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions
- Test data: Quick reply text "UAT CP020 retest"
- Side effects: Sends 1 quick reply; leaves 1 draft in Drafts

**Steps**

1. Contacts: open "UAT CP007 Contact" and click its email action
2. Close that tab with nothing typed (an untouched email is not saved to Drafts). In an open conversation use the quick reply box at the bottom and Send
3. Switch the browser to a phone width (375 x 812), reload /mail, tap New email
4. Tap the first tab in the strip
5. In the tab strip under the message list, tap the draft tab
6. Close the draft with its X, then set the browser back to desktop width

**Expected**

1. /mail opens with a new email to that address in the reading pane
2. The quick reply is sent as before
3. The email being written fills the screen; the tab strip is at the bottom
4. The message list shows again, with the tab strip at the bottom of the list; the draft tab is still there
5. The draft fills the screen again with what was typed
6. The draft closes and is in Drafts; the strip is gone when no draft is open

- [ ] Result:

## MTD-CP-019 (Access, P1): Signatures belong to the person; other mailboxes are refused

- Role: Member
- Preconditions: The owner has signed in demo@mailtide.sentire.solutions in the tester's browser (not a member of Support)
- Test data: fetch() from the MailTide page, signed in as demo@
- Side effects: None (refused calls)

**Steps**

1. Open Settings > Signatures
2. API check from the app page: POST /api/signatures with mailbox support@sentire.solutions, name "x", body "x"
3. API check: DELETE /api/signatures?id= the id of one of the Owner's signatures (read the id while signed in as the Owner first)

**Expected**

1. The list is empty: none of the Owner's signatures show. There is no "Signatures for" picker
2. Answer 403: You can't send from that mailbox
3. Answer 404; the Owner still has the signature

- [ ] Result:

## MTD-CP-028 (Access, P1): Team signatures: a mailbox that is not a member sees none (step 4 only)

- Role: Member
- Preconditions: Signed in as demo@mailtide.sentire.solutions (not a member of Support). Steps 1 to 3 passed on 0.7.4
- Test data: fetch() from the MailTide page
- Depends on: MTD-CP-019
- Side effects: None

**Steps**

4. API check as demo@: GET /api/signatures

**Expected**

4. The answer holds no signature of Support (no "Support team", no "Team")

- [ ] Result:

## R-03 (Format text, P3): A line formatted with Quote shows in the reader (observation 3)

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions
- Test data: Subject "UAT R03 quote"
- Side effects: Sends 1 email to the Owner

**Steps**

1. New email to CRCanlubo@sentire.solutions, subject "UAT R03 quote"
2. Type "Normal line", Enter, type "Quoted line", then click Quote on the Format text tab
3. Send
4. Open the email in Inbox

**Expected**

1. In the composer the second line has a grey bar on its left
2. In the reader both lines show without clicking "..."; the quoted line keeps its grey bar
3. On a reply to an older email, the quoted original is still folded behind "..."

- [ ] Result:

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
4. The draft opens in plain text ("Plain text" shown, formatting buttons greyed); "Hello", an empty line, then the signature
5. Both are gone from Drafts

- [ ] Result:

## R-05 (Compose, P3): The address message goes away when the address is fixed (observation 5)

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions
- Test data: Typed text "uat-r05"
- Side effects: None

**Steps**

1. New email. In To type "uat-r05" and press Tab (a red chip)
2. Click Send
3. Remove the red chip with its X
4. Click Send again with no recipient, then type CRCanlubo@sentire.solutions in To and press Tab
5. Discard the draft

**Expected**

1. A red chip "uat-r05"
2. Message: One of the addresses is not complete. Check the ones marked in red.
3. The message is gone
4. Message: Add at least one recipient. It goes away when the address is added
5. The draft is gone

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

**Expected**

1 and 2. Both are sent
3. "UAT R06 high" shows a red "High importance" mark next to the date; "UAT R06 low" shows a blue "Low importance" mark
4. No mark

- [ ] Result:

## R-07 (Regression, P2): Formatted email and quick check of the desktop layout

- Role: Owner
- Preconditions: Signed in as CRCanlubo@sentire.solutions
- Test data: Subject "UAT R07"
- Side effects: Sends 1 email to the Owner

**Steps**

1. Desktop width. New email to CRCanlubo@sentire.solutions, subject "UAT R07", type a line, make one word Bold and one word red, Send
2. Open it in Inbox
3. Open any conversation and start a Reply, then click the first tab in the strip and back to the draft tab
4. Discard the reply

**Expected**

1. Sent
2. Bold and red show; Arial 12pt; the signature is under the text
3. The tab strip sits under the reading pane as on 0.7.4 (not under the list at desktop width); switching tabs keeps what was typed
4. The draft is gone

- [ ] Result:
