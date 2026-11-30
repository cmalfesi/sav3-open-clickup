ALTER TABLE `Attachment` ADD `commentId` text REFERENCES Comment(id) ON DELETE CASCADE;--> statement-breakpoint
CREATE INDEX `Attachment_commentId_index` ON `Attachment` (`commentId`);--> statement-breakpoint
ALTER TABLE `Comment` ADD `deletedAt` DATETIME;