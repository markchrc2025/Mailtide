# UAT cases: MailTide webmail 0.6.0, writing an email in the reading pane

- **Product:** MailTide web app (Sentire Mail)
- **Project key:** MTD
- **Process:** Writing an email in the reading pane (Outlook style): open-item tabs under the pane, recipient suggestions with Tab to lock in, signatures with defaults per mailbox, drafts that save by themselves
- **Build:** webmail 0.6.0 (shown in Help and at /api/health)
- **Commit:** markchrc2025/Mailtide branch mailtide-webmail, commit "MailTide Web 0.6.0" (folder webmail)
- **Environment:** Production, https://mailtide.sentire.solutions (Dokploy app MailTide Web)
- **Test accounts:** CRCanlubo@sentire.solutions (Org Owner, member of Support with Full access); a second mailbox with the Member role for MTD-CP-019. Send test emails only to these mailboxes or to an address the owner controls.
- **Test data setup:** At least one contact in Contacts with an email address; at least one email in Sent; the shared mailbox support@sentire.solutions. No signatures need to exist before the run (MTD-CP-008 creates them).
- **Out of scope:** The full ribbon (File, Home, View, Help, Message, Insert, Format text, Options) and its expand/collapse: stage 2 of MTD-112. Formatted (bold, colour, logo) signatures and bodies. Schedule send. Opening an email in its own window.
- **Known issues:** Signatures are plain text in this build. A draft with more than 5 MB of attachments is saved only on Save draft or when its tab is closed. Bcc of a saved draft is not restored when the draft is opened again (as before 0.6.0).
- **UAT task:** MTD-113 (stage 1 of MTD-112)
- **Prepared by:** Claude (claude.ai build chat), 2026-11-30

Workbook in the repo: `docs/uat/webmail-compose-pane/UAT_MTD_webmail-compose-pane_0.6.0.xlsx`

## MTD-CP-001 (Compose, P1): New email opens in the reading pane, not in a popup

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions

**Steps**

1. Open /mail and select any email
2. Click New email in the ribbon

**Expected**

1. The email shows in the reading pane
2. A blank email replaces it inside the reading pane: Send button, Attach file, Signature, a To line, a Cc line, a Bcc link, "Add a subject" and the message box. No floating window at the bottom right. A tab strip appears under the pane with two tabs: the email that was open, and "(No subject)" with a pencil and an X

- [ ] Result:

## MTD-CP-002 (Tabs, P1): Switch between reading and writing; several drafts at once

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-001

**Steps**

1. With the draft from MTD-CP-001 open, type "First" as the subject
2. Click the tab of the email
3. Click the draft tab
4. Press c (outside any text box) or click New email again
5. Click another email in the list

**Expected**

1. The draft tab reads "First"
2. The email shows; the draft tab stays
3. The draft shows again with "First" still typed
4. A second draft opens with its own "(No subject)" tab; the first draft keeps its text
5. That email opens in the pane and its tab becomes the active one; both draft tabs remain

- [ ] Result:

## MTD-CP-003 (Recipients, P1): Suggestions while typing, Tab locks one in

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: cr, sup
- Depends on: MTD-CP-001

**Steps**

1. In a new email click the To line and type: cr
2. Press Tab
3. Type: sup
4. Press Enter

**Expected**

1. A list opens under the line. Each row shows a name, an address and where it comes from. The first row is highlighted
2. The highlighted person becomes a chip in the To line; the cursor stays in the To line
3. A new list opens (Support)
4. Support becomes a second chip

- [ ] Result:

## MTD-CP-004 (Recipients, P2): Arrow keys, mouse, and a small typing slip

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: ccanlubo@sentire.solutions
- Depends on: MTD-CP-003

**Steps**

1. In To type a letter that matches several people, press Arrow Down, then Tab
2. Type letters of another person and click a row with the mouse
3. Type: ccanlubo@sentire.solutions (the r is missing)

**Expected**

1. The second row is the one added
2. The clicked person is added and the cursor is still in the To line
3. crcanlubo@sentire.solutions is suggested

- [ ] Result:

## MTD-CP-005 (Recipients, P1): No match: Tab keeps what was typed; an incomplete address is marked and cannot be sent

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: A new address the owner controls; notfinished@
- Depends on: MTD-CP-003

**Steps**

1. In To type a full new address the app does not know, press Tab
2. Type: notfinished@ and press Tab
3. Click Send
4. Click the X on the red chip

**Expected**

1. The address becomes a normal chip
2. A red chip appears
3. Nothing is sent; a message says an address is not complete
4. The red chip is removed

- [ ] Result:

## MTD-CP-006 (Recipients, P2): Paste several, Backspace, Cc and Bcc

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: a@example.com; b@example.com, c@example.com
- Depends on: MTD-CP-003

**Steps**

1. Paste into To: a@example.com; b@example.com, c@example.com
2. With the To line empty of typed text press Backspace
3. Click Bcc at the right of the To line
4. Type in Cc and in Bcc

**Expected**

1. Three chips appear
2. The last chip is removed
3. A Bcc line appears under Cc
4. Suggestions and Tab work the same in Cc and Bcc; a person already in a line is not suggested again for that line

- [ ] Result:

## MTD-CP-007 (Recipients, P2): Suggestions come from Contacts, the organization and Sent

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-003

**Steps**

1. Type the first letters of a person saved in Contacts
2. Type the first letters of a colleague mailbox in the organization
3. Type the first letters of an address you only emailed before (not a contact)

**Expected**

1. The row is labelled Contact
2. The row is labelled Your organization (or Shared mailbox for Support; You for your own address)
3. The row is labelled Emailed before

- [ ] Result:

## MTD-CP-008 (Signatures, P1): Add signatures and set the defaults

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: Full, Short
- Side effects: Creates 2 signatures

**Steps**

1. Click the gear, then Signatures
2. Click Add signature. Name: Full. Text: three lines of your choice. Tick "Set default for new messages". Save
3. Add a second one. Name: Short. Tick "Set default for replies and forwards". Save
4. Try to add another one named Full
5. Reload the page

**Expected**

1. The Signatures page opens (Back to mail at the top left)
2. "Full" is listed with the badge New messages; the first select shows Full
3. "Short" is listed with the badge Replies and forwards
4. Refused: a signature with that name already exists
5. Both signatures and both defaults are still there

- [ ] Result:

## MTD-CP-009 (Signatures, P1): A new email starts with the default signature

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-008

**Steps**

1. Back to mail, New email
2. Close the tab with its X without typing anything

**Expected**

1. The message box holds an empty first line, an empty line, then the "Full" signature. The cursor is in the To line
2. The tab closes and nothing is saved to Drafts

- [ ] Result:

## MTD-CP-010 (Signatures, P1): A reply starts with the reply signature above the quoted email

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-008

**Steps**

1. Open an email from someone else, click Reply in the ribbon
2. Open an email, click Forward

**Expected**

1. The reply opens in the reading pane with its own tab. "Short" sits above the line "On ..., ... wrote:"
2. "Short" sits above "---------- Forwarded message ----------"

- [ ] Result:

## MTD-CP-011 (Signatures, P1): Signature menu: switch, none, and the settings link

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-008

**Steps**

1. In a new email type "Hello" on the first line
2. Signature > Short
3. Signature > No signature
4. Signature > Full
5. Signature > Signatures...

**Expected**

1. Text is in the message
2. "Full" is replaced by "Short"; "Hello" is untouched; Short has the tick in the menu
3. The signature is removed; "Hello" stays
4. "Full" is added under "Hello"
5. The Signatures page opens in a new browser tab; the email being written is still open in the first tab

- [ ] Result:

## MTD-CP-012 (Signatures, P2): Edit and delete

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-008
- Side effects: Deletes the signature "Short"

**Steps**

1. On the Signatures page click the pencil on Short, change the text, Save
2. Start a reply in mail
3. Delete Short (trash icon), confirm
4. Start another reply

**Expected**

1. The list shows the new text
2. The reply uses the new text
3. Short is gone; "Default for replies and forwards" shows No signature
4. The reply has no signature

- [ ] Result:

## MTD-CP-013 (Signatures, P2): A shared mailbox has its own signatures

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions; member of Support with Send as or Full access
- Test data: Team
- Depends on: MTD-CP-008
- Side effects: Creates 1 signature for Support

**Steps**

1. Signatures page: choose "Support (support@sentire.solutions), shared" in "Signatures for"
2. Add a signature "Team" as default for new messages
3. In mail, New email. Change From to Support
4. Change From back to your own address

**Expected**

1. The list is empty for Support; your own signatures are not shown
2. "Team" is listed for Support only
3. The signature in the message changes from "Full" to "Team"
4. It changes back to "Full"

- [ ] Result:

## MTD-CP-014 (Drafts, P1): A draft saves by itself, as one copy

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT draft 1
- Depends on: MTD-CP-001
- Side effects: Creates 1 draft

**Steps**

1. New email. Add yourself in To, subject "UAT draft 1", type a line
2. Wait 10 seconds without typing
3. Type another line, wait 10 seconds
4. Open the Drafts folder (the draft tab stays open)

**Expected**

1. Nothing shows beside the subject yet
2. "Draft saved at [time]" shows at the right of the subject line
3. The time updates
4. Drafts holds exactly one "UAT draft 1"

- [ ] Result:

## MTD-CP-015 (Drafts, P1): The X on a tab saves and closes; the draft opens again in a tab

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT draft 1
- Depends on: MTD-CP-014

**Steps**

1. In the draft from MTD-CP-014 type one more line and at once click the X on its tab
2. In Drafts click "UAT draft 1"
3. Click "UAT draft 1" in the list a second time

**Expected**

1. The tab closes and a message says Saved to Drafts
2. It opens in the reading pane with all three lines, the recipient as a chip, and a tab
3. The same tab comes to the front; no second tab opens

- [ ] Result:

## MTD-CP-016 (Drafts, P1): Discard deletes the draft

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT draft 1
- Depends on: MTD-CP-015
- Side effects: Deletes the test draft

**Steps**

1. With "UAT draft 1" open click the trash icon at the top right of the email
2. Click Discard
3. Look at Drafts

**Expected**

1. A question asks whether to discard
2. The tab closes; a message says Discarded
3. "UAT draft 1" is no longer in Drafts

- [ ] Result:

## MTD-CP-017 (Send, P1): Send from the pane

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT send 1
- Depends on: MTD-CP-008
- Side effects: Sends 1 email to the owner and 1 Bcc address

**Steps**

1. New email. To: your own address. Bcc: a second address you control. Subject "UAT send 1", one line of text
2. Wait until "Draft saved at" shows
3. Click Send
4. Check Inbox, Sent and Drafts

**Expected**

1. Chips in To and Bcc
2. Saved
3. The tab closes; a message says Sent
4. The email is in Inbox with the "Full" signature under the text; one copy in Sent; nothing left in Drafts; the Bcc address received it and Bcc is not shown to the To recipient

- [ ] Result:

## MTD-CP-018 (Send, P2): Attachments, forward with attachments, Ctrl+Enter

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT attach; any file under 1 MB
- Depends on: MTD-CP-017
- Side effects: Sends 2 emails to the owner

**Steps**

1. New email to yourself, subject "UAT attach", click Attach file and pick a small file
2. Press Ctrl+Enter (Cmd+Enter on a Mac)
3. Open the received email, click Forward
4. Send the forward to yourself without a subject change

**Expected**

1. The file shows as a chip under the message
2. The email is sent
3. The forward opens in the pane with the file already attached
4. It arrives with the file

- [ ] Result:

## MTD-CP-019 (Access, P1): Signatures belong to the person; other mailboxes are refused

- Role: Member
- Preconditions: Signed in as the Member test mailbox, not a member of Support
- Test data: fetch() from the MailTide page, signed in as the Member
- Depends on: MTD-CP-008

**Steps**

1. Open Settings > Signatures
2. API check from the app page: POST /api/signatures with mailbox support@sentire.solutions, name "x", body "x"
3. API check: DELETE /api/signatures?id= the id of one of the Owner's signatures

**Expected**

1. The list is empty: none of the Owner's signatures show. There is no "Signatures for" picker
2. Answer 403: You can't send from that mailbox
3. Answer 404; the Owner still has the signature

- [ ] Result:

## MTD-CP-020 (Regression, P2): Other ways to start an email, and phone width

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-001
- Side effects: Sends 1 quick reply

**Steps**

1. Contacts: open a contact and click its email action
2. In an open conversation use the quick reply box at the bottom and Send
3. Switch the browser to a phone width, reload /mail, tap New email
4. Tap the first tab in the strip

**Expected**

1. /mail opens with a new email to that address in the reading pane
2. The quick reply is sent as before
3. The email being written fills the screen; the tab strip is at the bottom
4. The message list (or the open email) shows again; the draft tab remains

- [ ] Result:
