# UAT: Attachments up to 25 MB with drag and drop, MailTide Web 0.11.6 (MTD-137)

Mockup: Project, Postal and MailTide/MTD-137_Attachments_Drag_Drop_Mockup_2026-12-06.html.
Environment: https://mailtide.sentire.solutions (production). Confirm /api/health shows build 0.11.6.
Account: uat-settings@mailtide.sentire.solutions in the built-in browser (already signed in). Never type a password on production.
Send only to uat-settings@mailtide.sentire.solutions and mcrc.business.solutions@gmail.com.
Test files: make them in the page with JavaScript (DataTransfer on the file input or a synthetic drop/paste) when the native file picker cannot be driven; say so in the remarks. Sizes: 1 MB, 6 MB, 20 MB, 26 MB.
Run label "UAT 0.11.6 2026-12-06".

## Attach
- [ ] **AT-01 Attach file button.** New email, Insert, Attach file, a 1 MB file. Expected: a card with the file type, name, "Uploading N%" and an orange line growing along its bottom edge, then "Attached · 1.0 MB" in green; under the cards "1.0 MB of 25 MB" with a meter.
- [ ] **AT-02 Drag and drop.** Drag a file over the email being written. Expected: the writing area shows a dashed orange box "Drop files to attach, Up to 25 MB in total"; dropping adds a card as in AT-01; dragging out without dropping hides the box. Dropping inside the text does not put the file into the text.
- [ ] **AT-03 Paste.** Copy an image (or a file) and paste with Cmd or Ctrl+V into the text. Expected: it is added as an attachment card ("Pasted image ..." for a screenshot), not inside the text.
- [ ] **AT-04 Several at once.** Add three files in one go. Expected: three cards, each with its own progress.

## Limits
- [ ] **AT-05 25 MB total.** Add a 20 MB file, then a 6 MB file. Expected: the 6 MB file is refused with "... (6.0 MB) was not added: attachments can be up to 25 MB in total, and 5.0 MB is left."; the 20 MB card stays.
- [ ] **AT-06 One file over 25 MB.** Add a 26 MB file. Expected: refused with the same kind of message; nothing uploads.

## Send
- [ ] **AT-07 Send a 6 MB attachment.** To uat-settings@, subject "UAT 0.11.6 AT-07". Expected: sent within seconds of the upload finishing; arrives with the attachment at its full size; no "Something went wrong".
- [ ] **AT-08 Send while uploading.** Add a 20 MB file and press Send at once. Expected: Send reads "Sending when uploads finish...", the subject line shows "Waiting for 1 file to finish uploading" with Cancel; when the upload ends the email sends by itself and arrives with the file.
- [ ] **AT-09 Cancel waiting.** As AT-08, press Cancel while waiting. Expected: nothing is sent; Send works again.
- [ ] **AT-10 Outside delivery.** Send "UAT 0.11.6 AT-10" with a 20 MB file to mcrc.business.solutions@gmail.com. Expected: arrives in Gmail (Inbox or Spam) with the file; no bounce (Postal now accepts 35 MB).

## Remove, cancel, retry
- [ ] **AT-11 Remove.** X on a finished card. Expected: card gone, meter goes down.
- [ ] **AT-12 Cancel an upload.** X while a card is uploading. Expected: card gone, upload stops.
- [ ] **AT-13 Retry.** Make an upload fail (switch the browser offline during an upload). Expected: red card "Upload stopped. Check your connection." with Retry; Send refuses with "A file did not upload. Retry it or remove it, then send again."; back online, Retry finishes it.

## Drafts and forwarding
- [ ] **AT-14 Draft keeps attachments.** Add a 6 MB file, wait for "Draft saved at ...", close the email, open the draft from Drafts. Expected: the file is there ("Preparing", then "Attached"); sending it works.
- [ ] **AT-15 Forward keeps attachments.** Forward "UAT 0.11.6 AT-07". Expected: its attachment shows as a card, becomes "Attached", and the forward arrives with it.

## Regression
- [ ] **AT-16** A normal email without attachments still sends; Reply and Reply all still work; the subject box keeps its width.

Cleanup: list the test emails in the results file.
