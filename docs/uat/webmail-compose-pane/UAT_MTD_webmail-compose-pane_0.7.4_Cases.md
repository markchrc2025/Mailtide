# UAT cases: MailTide webmail 0.7.4, writing an email in the reading pane, with the full ribbon

- **Product:** MailTide web app (Sentire Mail)
- **Project key:** MTD
- **Process:** Writing an email in the reading pane (Outlook style): the full ribbon (File, Home, View, Help, and Message, Insert, Format text, Options while writing) with expand and collapse, open-item tabs under the pane, recipient suggestions with Tab to lock in, formatted text, signatures with defaults per mailbox and team signatures for shared mailboxes, drafts that save by themselves
- **Build:** webmail 0.7.4 (shown on the Help tab of the ribbon and at /api/health); includes 0.6.0 to 0.7.3
- **Commit:** markchrc2025/Mailtide branch mailtide-webmail, commit "MailTide Web 0.7.4" (folder webmail)
- **Environment:** Production, https://mailtide.sentire.solutions (Dokploy app MailTide Web)
- **Test accounts:** CRCanlubo@sentire.solutions (Org Owner, member of Support with Full access); a second mailbox with the Member role for MTD-CP-019 and MTD-CP-028. Send test emails only to these mailboxes or to an address the owner controls. Do not leave a tab open on a mailbox whose sign-in fails.
- **Test data setup:** At least one contact in Contacts with an email address (the owner adds one, or allows the tester in the run prompt to create "UAT CP007 Contact" with christian.canlubo@mcrctas.com); at least one email in Sent; the shared mailbox support@sentire.solutions. No signatures need to exist before the run (MTD-CP-008 creates them). Only the owner can do: every sign-in (including MTD-CP-031), a real clipboard paste in MTD-CP-006, and closing the browser's print box in MTD-CP-023 and MTD-CP-026. Keep the computer awake for the whole run.
- **Out of scope:** Commands shown greyed out with "coming soon": Block sender, Rules, Categorize, Pin, Snooze, Undo (Home); Message preview, Zoom, Reading pane, Density; Import mail; Pictures, Table; Schedule send (MTD-114), delivery and read receipts, Mail template. Formatted signatures in Settings (a signature is plain text until it is in an email). Opening an email in its own window. Draw tab and Microsoft-only items.
- **Known issues:** Text pasted into a message arrives without its formatting (by design). A draft with more than 5 MB of attachments is saved only on Save draft or when its tab is closed. Bcc of a saved draft is not restored when the draft is opened again. Print opens a small window: the browser must allow pop-ups for MailTide. A font that is not installed on the reader's computer shows as its fallback. The test mailbox test@mailtide.sentire.solutions was being refused by the mail server on 30 Nov (cause unknown): sign it out and in again before using it.
- **UAT task:** MTD-113 (MTD-112, stages 1 and 2)
- **Prepared by:** Claude (claude.ai build chat), 2026-11-30

Workbook in the repo: `docs/uat/webmail-compose-pane/UAT_MTD_webmail-compose-pane_0.7.4.xlsx`

31 cases. Run all of them on 0.7.4: the 7 cases run on 0.7.1 (partial run of 30 Nov) count as not run, because the screens changed. MTD-CP-005 is the retest of MTD-115. MTD-CP-029 to 031 are new.

## MTD-CP-001 (Compose, P1): New email opens in the reading pane, not in a popup

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions

**Steps**

1. Open /mail and select any email
2. Click New email in the ribbon

**Expected**

1. The email shows in the reading pane
2. A blank email replaces it inside the reading pane: Send button, a To line, a Cc line, a Bcc link, "Add a subject" and the message box. No floating window at the bottom right. A tab strip appears under the pane with two tabs: the email that was open, and "(No subject)" with a pencil and an X. The ribbon gains four tabs (Message, Insert, Format text, Options) and shows Message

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

1. A list opens under the line. No orange box is drawn around the To line while typing; only its underline turns orange. Each row shows a name, an address and where it comes from. The first row is highlighted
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
3. Type: ccanlubo@sentire.solutions (the r is missing). Do not press Tab yet
4. Press Arrow Down, then Tab

**Expected**

1. The second row is the one added
2. The clicked person is added and the cursor is still in the To line
3. crcanlubo@sentire.solutions is listed but not highlighted, and the hint under the list says Tab or Enter keeps the address as typed (changed by the MTD-115 fix: Tab alone would keep ccanlubo@)
4. Arrow Down highlights crcanlubo@sentire.solutions and Tab adds it as the chip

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

1. If a list opens, no row is highlighted. The address becomes a normal chip exactly as typed (retest of MTD-115: try c@example.com)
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

1. Type the first letters of a person saved in Contacts (see Test data setup on the cover)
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

1. Click the gear at the top right (or ribbon: File > Signatures)
2. Click Add signature. Name: Full. Text: three lines of your choice. Tick "Set default for new messages". Save
3. Add a second one. Name: Short. Tick "Set default for replies and forwards". Save
4. Try to add another one named Full
5. Close Settings with the X, reload the page, open the gear again

**Expected**

1. A Settings window opens over the mail screen: Account and Mail on the left, Signatures beside them, the Signatures page on the right with an X
2. "Full" is listed with the badge New messages; the "Default for new messages" box shows Full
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

1. The message holds an empty first line, an empty line, then the "Full" signature. The cursor is in the To line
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
2. Ribbon, Message tab: Signature > Short
3. Signature > No signature
4. Signature > Full
5. Signature > Signatures...

**Expected**

1. Text is in the message
2. "Full" is replaced by "Short"; "Hello" is untouched; Short has the tick in the menu
3. The signature is removed; "Hello" stays
4. "Full" is added under "Hello"
5. The Settings window opens over the mail screen on Signatures. No new browser tab. After closing it with the X the email being written is still there with its text

- [ ] Result:

## MTD-CP-012 (Signatures, P2): Edit and delete

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Depends on: MTD-CP-008
- Side effects: Deletes the signature "Short"

**Steps**

1. In Settings > Signatures click the pencil on Short, change the text, Save
2. Start a reply in mail
3. In Settings > Signatures delete Short (trash icon), confirm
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

1. Settings > Signatures: open "Signatures for" and choose Support (support@sentire.solutions), marked Shared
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

1. New email to yourself, subject "UAT attach", on the Message tab click Attach file and pick a small file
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

## MTD-CP-021 (Ribbon, P1): Tabs, and expand or collapse

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions

**Steps**

1. Open /mail with no email being written. Click File, Home, View, Help in turn
2. Click the small arrow at the right end of the ribbon
3. Click each tab again
4. Reload the page
5. Click the arrow again (or View > Classic ribbon)

**Expected**

1. Each tab shows its own commands in named groups (for example Home: New, Delete, Respond, Move, Tags, Print, Undo). Some commands are greyed out: see MTD-CP-030. Message, Insert, Format text and Options are not shown
2. The ribbon becomes one line; the names under the groups go away; the arrow points down
3. The same commands, on one line
4. The ribbon is still one line
5. The tall ribbon is back and stays after a reload

- [ ] Result:

## MTD-CP-022 (Ribbon, P1): Home commands act on the open or ticked emails

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions

**Steps**

1. With no email selected look at Delete, Archive, Reply, Print
2. Open an email. Click Mark unread, then Star
3. Tick two emails, click Mark read
4. Click the three-line button at the left of the tabs, twice
5. View > Conversations, twice

**Expected**

1. They are greyed out
2. The email becomes unread, then starred
3. Both become read; the ticks stay
4. The folder pane hides, then shows
5. The list switches between one row per email and one row per conversation

- [ ] Result:

## MTD-CP-023 (Ribbon, P2): File and Help tabs

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Side effects: Downloads 1 file

**Steps**

1. Open an email. File > Print
2. File > Save as .eml
3. Help > Keyboard shortcuts
4. Help > Connection check
5. Help > Send feedback, then discard the email that opens

**Expected**

1. A small window opens with the subject, From, To, Date and the email, and the print box appears
2. A file named email-[number].eml downloads; it opens in a mail program
3. The shortcuts show at the right of the group
4. A message says Connected with the build number 0.7.4
5. A new email to support@sentire.solutions with the subject "MailTide feedback" opens in the reading pane

- [ ] Result:

## MTD-CP-024 (Format, P1): Format text: bold, colour, lists, alignment, undo

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT format
- Depends on: MTD-CP-008
- Side effects: Sends 1 email to the owner

**Steps**

1. New email to yourself, subject "UAT format". Look at the Font and Size boxes, then type three lines
2. Select the first line; Message tab: Bold, then Font colour > red
3. Select lines two and three; click Bullets
4. Put the cursor in line one; click Centre. Click Undo once, then Redo
5. Select a word; Highlight > yellow; then Clear formatting on that word
6. Send, then open the email in the Inbox

**Expected**

1. Font shows Arial and Size shows 12. Text is in the message
2. The line is bold and red; the selection stays in the message
3. They become a bulleted list
4. Line one is centred; Undo puts it back to the left; Redo centres it
5. The word is highlighted, then plain
6. The received email shows the bold red centred line and the bulleted list. The signature is under them

- [ ] Result:

## MTD-CP-025 (Format, P2): Font, size, link, emoji, quote

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT insert; sentire.solutions
- Depends on: MTD-CP-021
- Side effects: Sends 1 email to the owner

**Steps**

1. New email to yourself, subject "UAT insert". Type a line, select it; open Font and choose Georgia, open Size and choose 18. Then click in a line you did not change
2. Select a word; Message > Link; type sentire.solutions; Add link
3. Click at the end of the text; Insert tab > Emoji; click one
4. Type a new line; Message > Quote
5. Send and open it

**Expected**

1. The Font list is MailTide's own menu (not the browser's), 24 fonts, each written in its own typeface, with a tick on the current one. The line turns to Georgia and gets bigger; the boxes read Georgia and 18. In the unchanged line they read Arial and 12 again
2. The word becomes a link
3. The emoji is added where the cursor was; the Emoji box stays open for more until you click outside it
4. The line gets a bar on its left
5. All of it arrives as written; the link opens https://sentire.solutions

- [ ] Result:

## MTD-CP-026 (Options, P2): Show fields, importance, plain text, print draft, save draft

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Test data: UAT options
- Depends on: MTD-CP-008
- Side effects: Sends 1 email to the owner

**Steps**

1. New email. Options tab: untick Show Cc, tick Show Bcc, untick Show From, then set them back
2. Click High importance
3. Type a line and make it bold. Click Switch to plain text, confirm
4. Click Print draft
5. Click Save draft
6. Address it to yourself, subject "UAT options", Send. Open it

**Expected**

1. The Cc, Bcc and From lines hide and show
2. "High importance" shows beside the Send button and the ribbon button looks pressed
3. The bold is removed; "Plain text" shows beside Send; the formatting buttons on Message and Format text are greyed out
4. A print window shows the draft
5. "Draft saved at [time]" shows
6. It arrives marked as important (a red mark in Outlook) with no formatting

- [ ] Result:

## MTD-CP-027 (Signatures, P1): Team signature for a shared mailbox

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions; Full access to Support
- Test data: Support team
- Depends on: MTD-CP-013
- Side effects: Creates 1 team signature

**Steps**

1. Settings > Signatures; choose Support in "Signatures for"
2. In "Team signatures" click Add team signature. Name: Support team. Leave both "Team default" ticks on. Save
3. In mail, New email; change From to Support
4. Message > Signature
5. Back in Settings > Signatures set "Default for new messages" to your own "Team" signature (from MTD-CP-013); start another email from Support

**Expected**

1. Two lists show: Team signatures, and Your own signatures for this mailbox
2. "Support team" is listed with the badges Team default: new messages and Team default: replies and forwards
3. The message starts with your own "Team" signature if MTD-CP-013 set one as your default for Support; otherwise with "Support team"
4. "Support team" is listed with a Team label, beside your own
5. The new email starts with your own "Team" signature; "Support team" is still in the menu

- [ ] Result:

## MTD-CP-028 (Access, P1): Team signatures: who sees and who may change them

- Role: Member
- Preconditions: A second member of Support with Send as (not Full) access; and a mailbox that is not a member
- Test data: fetch() from the MailTide page
- Depends on: MTD-CP-027

**Steps**

1. As the Send as member open Settings > Signatures > Support
2. As that member start an email from Support
3. API check as that member: POST /api/signatures with mailbox support@sentire.solutions, team true, name "x", body "x"
4. As the mailbox that is not a member: GET /api/signatures

**Expected**

1. "Support team" is listed; there is no Add team signature button and no pencil or trash on it
2. The email starts with "Support team"
3. Answer 403: only members with Full access can change the team's signatures
4. The answer holds no signature of Support

- [ ] Result:

## MTD-CP-029 (Settings, P1): MailTide's own dropdowns and the Settings window

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions
- Side effects: Moves 1 email to Archive and back

**Steps**

1. New email. Click the From box
2. Home tab: tick an email, click the Move to box, choose Archive; then move it back to Inbox from Archive
3. Click the gear. Click Mail, then Layout
4. Turn "Tall ribbon" off and on; turn "Folder pane" off and on
5. Press Esc

**Expected**

1. A MailTide menu opens under the box with your address ticked and Support below it. It is not the browser's grey list
2. The same kind of menu lists the folders; the email moves to Archive and back
3. The Settings window shows the Layout page with Conversations, Tall ribbon and Folder pane
4. Behind the window the ribbon becomes one line and tall again; the folder pane hides and shows
5. The window closes

- [ ] Result:

## MTD-CP-030 (Ribbon, P2): Commands that are still to come are greyed out and do nothing

- Role: Owner
- Preconditions: Signed in to MailTide as CRCanlubo@sentire.solutions

**Steps**

1. Home tab: hover over Block sender, Rules, Categorize, Pin, Snooze, Undo and click each
2. View tab: Message preview, Zoom, Reading pane, Density
3. New email. Message tab: Pictures, Table. Options tab: Schedule send, the two receipts, Mail template

**Expected**

1. Each is greyed out, shows "[name]: coming soon" on hover, and nothing happens on click
2. The same
3. The same; the two receipt boxes cannot be ticked

- [ ] Result:

## MTD-CP-031 (Sign-in, P1): Wrong passwords are limited, and they do not lock the web app out

- Role: Owner
- Preconditions: A private (Incognito) window on /login. HUMAN: the owner types every password
- Test data: nobody@mailtide.sentire.solutions
- Side effects: 8 failed sign-ins for a mailbox that does not exist

**Steps**

HUMAN: 1. Sign in as nobody@mailtide.sentire.solutions (a mailbox that does not exist) with any password, 9 times in a row
2. In the main window, check that your own mail still loads
3. API check from the app page in the main window: GET /api/health

**Expected**

1. Attempts 1 to 8 say the address or password is not right. Attempt 9 says: Too many attempts. Wait 10 minutes and try again
2. Mail loads as before: the failed attempts did not lock the web app out of the mail server
3. Answer 200 with imap true

- [ ] Result:
