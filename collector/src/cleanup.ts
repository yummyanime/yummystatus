import {
    httpHourlyLogs,
    httpLogs,
    lighthouseHourlyLogs,
    lighthouseLogs,
    nodeEvents,
    pingHourlyLogs,
    pingLogs,
} from "@yummystatus/db";
import { db } from "@yummystatus/db/client";
import { getTableName, lt, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { RAW_RETENTION_DAYS } from "../../domains.ts";

const RETENTION_DAYS = 40;

const TABLES = [
    {
        table: httpLogs,
        createdAt: httpLogs.createdAt,
        days: RAW_RETENTION_DAYS,
    },
    { table: httpHourlyLogs, createdAt: httpHourlyLogs.createdAt },
    {
        table: pingLogs,
        createdAt: pingLogs.createdAt,
        days: RAW_RETENTION_DAYS,
    },
    { table: pingHourlyLogs, createdAt: pingHourlyLogs.createdAt },
    { table: lighthouseLogs, createdAt: lighthouseLogs.createdAt },
    { table: lighthouseHourlyLogs, createdAt: lighthouseHourlyLogs.createdAt },
    { table: nodeEvents, createdAt: nodeEvents.createdAt },
];

export async function cleanupOldLogs(): Promise<void> {
    console.log(
        `--- Starting log cleanup at ${new Date().toISOString()} (Older than ${RETENTION_DAYS} days) ---`
    );
    for (const { table, createdAt, days = RETENTION_DAYS } of TABLES) {
        const result = await db
            .delete(table as PgTable)
            .where(lt(createdAt, sql`NOW() - ${`${days} day`}::interval`));
        console.log(
            `Log cleanup completed. Deleted ${result.rowCount} rows from ${getTableName(table)}.`
        );
    }
}
