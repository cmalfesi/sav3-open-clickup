CREATE TABLE `AiTaskWork` (
	`taskId` text PRIMARY KEY NOT NULL,
	`document` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`writeKey` text NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON UPDATE no action ON DELETE cascade
);
