CREATE TABLE `AiTaskWork` (
	`taskId` text PRIMARY KEY NOT NULL,
	`document` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`writeKey` text NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TRIGGER `AiAttachmentPreserve` BEFORE DELETE ON `Attachment`
WHEN EXISTS(SELECT 1 FROM `Task` WHERE id=OLD.taskId) AND (
 EXISTS(SELECT 1 FROM AiTaskWork w,json_each(w.document,'$.artifacts') art,json_each(art.value,'$.versions') v WHERE w.taskId=OLD.taskId AND json_extract(v.value,'$.attachmentId')=OLD.id)
 OR EXISTS(SELECT 1 FROM AiTaskWork w,json_each(w.document,'$.messages') m,json_each(m.value,'$.attachmentIds') f WHERE w.taskId=OLD.taskId AND f.value=OLD.id)
)
BEGIN SELECT RAISE(ABORT,'AI_HISTORY_ATTACHMENT'); END;
