// Gmail archives by removing the Inbox label, which no scripting command of Mail does:
// a move to All Mail or to a label leaves the message in Inbox. Mail's own Archive
// command does it, so this opens the message in its own window and presses the Archive
// button of its toolbar through System Events. Unlike the Message > Archive menu item, the
// button works while Mail is in the background. It needs Accessibility, and the button's
// name is Mail's English one.
const archiveSystemEvents = Application('System Events');
const archiveGmail = /(^|\.)(gmail|googlemail)\.com$/i;
const archiveUnavailable =
  "Mail's Archive button is unavailable; unlock the screen, close other windows showing the message and keep Archive in the toolbar of Mail's message window";

function archiveButton(name) {
  const windows = archiveSystemEvents.processes.byName('Mail').windows.whose({ name: name })();
  if (windows.length !== 1) return null;
  for (const element of windows[0].toolbars[0].entireContents()) {
    if (optional(() => element.role()) === 'AXButton' && optional(() => element.description()) === 'Archive') return element;
  }
  return null;
}

function archiveGmailAllMail(request, mailbox) {
  if (request.account === preludeLocal || preludeLeaf(mailbox).toLowerCase() !== 'all mail') return false;
  return archiveGmail.test(String(optional(() => findAccount(request.account).serverName())));
}

function main(request) {
  const found = findMessage(request);
  const captured = describe(found.message, found.mailbox);
  if (captured.messageId === '') throw refuse('the message has no Message-ID to confirm the archive by');
  // Archive does nothing on Gmail's All Mail copy, so a message found there is archived through its Inbox copy.
  const inAllMail = archiveGmailAllMail(request, found.mailbox);
  const confirmed = inAllMail ? 'Inbox' : found.mailbox;
  const source = locateMailbox({ account: request.account, mailbox: confirmed }).mailbox;
  let message = found.message;
  if (inAllMail) {
    const copies = source.messages.whose({ messageId: captured.messageId })();
    if (copies.length === 0) return captured;
    message = copies[0];
  }

  const before = Mail.windows.id();
  Mail.open(message);
  delay(2);
  const opened = Mail.windows.id().filter((id) => before.indexOf(id) === -1);
  if (opened.length !== 1) throw refuse(archiveUnavailable);
  const window = Mail.windows.byId(opened[0]);
  let button = null;
  try {
    button = archiveButton(window.name());
    if (!button || !button.enabled()) throw refuse(archiveUnavailable);
  } catch (error) {
    optional(() => window.close());
    throw error;
  }
  button.actions.byName('AXPress').perform();

  for (let attempt = 0; attempt < 20; attempt++) {
    delay(0.5);
    if (source.messages.whose({ messageId: captured.messageId }).id().length === 0) return captured;
  }
  throw refuse("Mail's Archive button was pressed but the message is still in " + confirmed);
}
