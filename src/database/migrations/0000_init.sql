CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text,
	`google_id` text,
	`is_email_verified` integer DEFAULT false NOT NULL,
	`email_verified_at` integer,
	`profile_image_url` text DEFAULT '/images/default.svg' NOT NULL,
	`role` text DEFAULT 'USER' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_users_email` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_users_google_id` ON `users` (`google_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`full_name` text DEFAULT '' NOT NULL,
	`college` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`year` text DEFAULT '' NOT NULL,
	`branch` text DEFAULT '' NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`avatar_url` text DEFAULT '/images/default.svg' NOT NULL,
	`role` text,
	`skills` text DEFAULT '[]' NOT NULL,
	`interests` text DEFAULT '[]' NOT NULL,
	`looking_for` text DEFAULT '[]' NOT NULL,
	`past_work` text DEFAULT '[]' NOT NULL,
	`availability_status` text DEFAULT 'Just exploring' NOT NULL,
	`weekly_hours_available` integer DEFAULT 0 NOT NULL,
	`hours_per_week` integer,
	`current_goal` text DEFAULT '' NOT NULL,
	`companion` text,
	`companion_prompt_seen` integer DEFAULT false NOT NULL,
	`is_builder` integer DEFAULT false NOT NULL,
	`builder_badge_awarded_at` integer,
	`profile_completion_percentage` integer DEFAULT 0 NOT NULL,
	`social_links` text DEFAULT '{"linkedin":"","github":"","twitter":"","portfolio":""}' NOT NULL,
	`privacy` text DEFAULT '{"hideYear":false,"hideBranch":false,"allowIntroRequests":true}' NOT NULL,
	`reputation_count` integer DEFAULT 0 NOT NULL,
	`weekly_streak` integer DEFAULT 0 NOT NULL,
	`founder_details` text DEFAULT '{"startupName":"","stage":""}' NOT NULL,
	`joiner_details` text DEFAULT '{"skills":[]}' NOT NULL,
	`is_onboarded` integer DEFAULT false NOT NULL,
	`city_key` text DEFAULT '' NOT NULL,
	`skill_keys` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_profiles_user_id` ON `profiles` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_profiles_college` ON `profiles` (`college`);--> statement-breakpoint
CREATE INDEX `idx_profiles_city_key` ON `profiles` (`city_key`);--> statement-breakpoint
CREATE TABLE `startup_members` (
	`id` text PRIMARY KEY NOT NULL,
	`startup_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text DEFAULT 'Team Member' NOT NULL,
	`joined_date` integer NOT NULL,
	FOREIGN KEY (`startup_id`) REFERENCES `startups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_startup_members_startup_user` ON `startup_members` (`startup_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_startup_members_user_id` ON `startup_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `startups` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`pitch` text NOT NULL,
	`problem` text DEFAULT '' NOT NULL,
	`solution` text DEFAULT '' NOT NULL,
	`industry_tags` text DEFAULT '[]' NOT NULL,
	`stage` text DEFAULT 'Idea' NOT NULL,
	`visibility` text DEFAULT 'PUBLIC' NOT NULL,
	`links` text DEFAULT '{"website":"","demo":"","github":"","pitchDeck":""}' NOT NULL,
	`invitations` text DEFAULT '[]' NOT NULL,
	`open_roles` text DEFAULT '[]' NOT NULL,
	`milestones` text DEFAULT '[]' NOT NULL,
	`is_archived` integer DEFAULT false NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_startups_owner_id` ON `startups` (`owner_id`);--> statement-breakpoint
CREATE INDEX `idx_startups_created_at` ON `startups` (`created_at`);--> statement-breakpoint
CREATE TABLE `blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`blocker_id` text NOT NULL,
	`blocked_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`blocker_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`blocked_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_blocks_blocker_blocked` ON `blocks` (`blocker_id`,`blocked_id`);--> statement-breakpoint
CREATE INDEX `idx_blocks_blocked_id` ON `blocks` (`blocked_id`);--> statement-breakpoint
CREATE TABLE `follows` (
	`id` text PRIMARY KEY NOT NULL,
	`follower_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_follows_follower_target` ON `follows` (`follower_id`,`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_follows_target_id` ON `follows` (`target_id`);--> statement-breakpoint
CREATE TABLE `shortlists` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`item_type` text NOT NULL,
	`item_id` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_shortlists_user_item` ON `shortlists` (`user_id`,`item_type`,`item_id`);--> statement-breakpoint
CREATE INDEX `idx_shortlists_item_id` ON `shortlists` (`item_id`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`post_type` text DEFAULT 'Update' NOT NULL,
	`body` text NOT NULL,
	`cover_image_url` text,
	`profile_image_url` text NOT NULL,
	`startup_name` text NOT NULL,
	`time` integer NOT NULL,
	`likes_count` integer DEFAULT 0 NOT NULL,
	`comments_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_posts_created_at` ON `posts` (`created_at`);