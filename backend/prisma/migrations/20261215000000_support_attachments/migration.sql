CREATE TABLE SupportAttachment (
  id INTEGER NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ticketId INTEGER NULL,
  replyId INTEGER NULL,
  filename VARCHAR(191) NOT NULL,
  storageKey CHAR(36) NOT NULL UNIQUE,
  mimeType VARCHAR(32) NOT NULL,
  byteSize INTEGER NOT NULL,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX SupportAttachment_ticketId_idx(ticketId),
  INDEX SupportAttachment_replyId_idx(replyId),
  CONSTRAINT SupportAttachment_one_message CHECK ((ticketId IS NULL) <> (replyId IS NULL)),
  CONSTRAINT SupportAttachment_ticketId_fkey FOREIGN KEY(ticketId) REFERENCES SupportMessage(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT SupportAttachment_replyId_fkey FOREIGN KEY(replyId) REFERENCES SupportReply(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE SupportMessage ADD COLUMN submissionKey CHAR(64) NULL, ADD UNIQUE INDEX SupportMessage_submissionKey_key(submissionKey);
ALTER TABLE SupportReply ADD COLUMN submissionKey CHAR(64) NULL, ADD UNIQUE INDEX SupportReply_submissionKey_key(submissionKey);
