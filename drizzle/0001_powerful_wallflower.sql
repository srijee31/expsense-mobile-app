CREATE TABLE `expense_backups` (
	`googleSub` varchar(255) NOT NULL,
	`email` varchar(320),
	`data` json NOT NULL,
	`revision` int NOT NULL DEFAULT 1,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `expense_backups_googleSub` PRIMARY KEY(`googleSub`)
);
