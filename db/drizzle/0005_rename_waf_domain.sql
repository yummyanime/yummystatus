DELETE FROM "http_hourly_logs" "o" WHERE "o"."domain" = 'waf.valtrix.org' AND EXISTS (SELECT 1 FROM "http_hourly_logs" "n" WHERE "n"."created_at" = "o"."created_at" AND "n"."domain" = 'valtrix.org' AND "n"."country" = "o"."country" AND "n"."city" = "o"."city");--> statement-breakpoint
DELETE FROM "ping_hourly_logs" "o" WHERE "o"."domain" = 'waf.valtrix.org' AND EXISTS (SELECT 1 FROM "ping_hourly_logs" "n" WHERE "n"."created_at" = "o"."created_at" AND "n"."kind" = "o"."kind" AND "n"."domain" = 'valtrix.org' AND "n"."country" = "o"."country" AND "n"."city" = "o"."city");--> statement-breakpoint
DELETE FROM "lighthouse_hourly_logs" "o" WHERE "o"."domain" = 'waf.valtrix.org' AND EXISTS (SELECT 1 FROM "lighthouse_hourly_logs" "n" WHERE "n"."created_at" = "o"."created_at" AND "n"."domain" = 'valtrix.org' AND "n"."url_path" = "o"."url_path" AND "n"."strategy" = "o"."strategy");--> statement-breakpoint
UPDATE "http_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "http_hourly_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "ping_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "ping_hourly_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "lighthouse_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "lighthouse_hourly_logs" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';--> statement-breakpoint
UPDATE "outage_reports" SET "domain" = 'valtrix.org' WHERE "domain" = 'waf.valtrix.org';