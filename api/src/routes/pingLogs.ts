import { zValidator } from "@hono/zod-validator";
import { pingHourlyLogs, pingLogs } from "@yummystatus/db";
import { db } from "@yummystatus/db/client";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { cache } from "../services/cache.ts";
import { resolveTimeRange, timeRangeSchema } from "../services/timeRange.ts";
import { getNodes } from "./nodes.ts";

const querySchema = timeRangeSchema.extend({
    domain: z.string().optional(),
    kind: z.enum(["site", "node"]).default("site"),
});

export const pingLogsRoute = new Hono().get(
    "/ping-logs",
    zValidator("query", querySchema),
    cache,
    async (c) => {
        const query = c.req.valid("query");
        const { hourly, filter } = resolveTimeRange(query);
        const t = hourly ? pingHourlyLogs : pingLogs;

        const rows = await db
            .select({
                domain: t.domain,
                country: t.country,
                city: t.city,
                network:
                    query.kind === "node" && !hourly
                        ? pingLogs.network
                        : sql<null>`null`,
                rtt_avg: t.rttAvg,
                rtt_min: t.rttMin,
                rtt_max: t.rttMax,
                packet_loss: t.packetLoss,
                created_at: t.createdAt,
            })
            .from(t)
            .where(
                and(
                    filter(t.createdAt),
                    eq(t.kind, query.kind),
                    isNotNull(t.city),
                    query.domain ? eq(t.domain, query.domain) : undefined
                )
            )
            .orderBy(asc(t.createdAt));

        return c.json(rows);
    }
);

type NodeLog = Awaited<ReturnType<typeof loadNodeLogs>>[number];

export const nodeSummaryRoute = new Hono().get(
    "/ping-logs/node-summary",
    zValidator("query", timeRangeSchema),
    cache,
    async (c) => {
        const [nodes, logs] = await Promise.all([
            getNodes(),
            loadNodeLogs(c.req.valid("query")),
        ]);
        const byDomain = groupBy(logs, ({ domain }) => domain ?? "");
        return c.json({
            items: nodes.map(({ key, inDns }) => {
                const nodeLogs = byDomain[key] ?? [];
                const cycle = nodeLogs.filter(
                    ({ created_at }) =>
                        created_at === nodeLogs[nodeLogs.length - 1]?.created_at
                );
                return {
                    key,
                    level: nodeLevel(inDns, cycle),
                    ms: meanRtt(cycle),
                    buckets: nodeBuckets(nodeLogs),
                };
            }),
            series: Object.values(
                groupBy(
                    nodes.flatMap(({ key }) => byDomain[key] ?? []),
                    ({ created_at }) => created_at
                )
            ).map((rows) => ({
                created_at: rows[0].created_at,
                rtt_avg: meanRtt(rows),
                rtt_min: mean(rows.map(({ rtt_min }) => rtt_min)),
                rtt_max: mean(rows.map(({ rtt_max }) => rtt_max)),
                packet_loss: mean(rows.map(lossOf)),
            })),
        });
    }
);

async function loadNodeLogs(query: z.infer<typeof timeRangeSchema>) {
    const { hourly, filter } = resolveTimeRange(query);
    const t = hourly ? pingHourlyLogs : pingLogs;
    const rows = await db
        .select({
            domain: t.domain,
            country: t.country,
            city: t.city,
            network: hourly ? sql<null>`null` : pingLogs.network,
            rtt_avg: t.rttAvg,
            rtt_min: t.rttMin,
            rtt_max: t.rttMax,
            packet_loss: t.packetLoss,
            created_at: t.createdAt,
        })
        .from(t)
        .where(
            and(
                filter(t.createdAt),
                eq(t.kind, "node"),
                isNotNull(t.city),
                ne(t.city, "yummystatus")
            )
        )
        .orderBy(asc(t.createdAt));
    return rows.map(({ created_at, ...row }) => ({
        ...row,
        created_at: created_at?.toISOString() ?? "",
    }));
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
    const groups: Record<string, T[]> = {};
    for (const item of items) {
        const key = getKey(item);
        groups[key] ??= [];
        groups[key].push(item);
    }
    return groups;
}

function mean(values: (number | null)[]) {
    const valid = values.filter((value) => value !== null);
    return valid.length
        ? valid.reduce((sum, value) => sum + value, 0) / valid.length
        : null;
}

function lossOf({ packet_loss }: NodeLog) {
    return packet_loss ?? 100;
}

function hasLoss(log: NodeLog) {
    return lossOf(log) > 0;
}

function meanRtt(logs: NodeLog[]) {
    return mean(logs.map(({ rtt_avg }) => rtt_avg));
}

function nodeLevel(
    inDns: boolean | null,
    cycle: NodeLog[]
): "stable" | "warning" | "critical" {
    const down = cycle.filter((log) => lossOf(log) >= 100).length;
    if (
        inDns === false ||
        (cycle.length > 0 && down >= Math.min(cycle.length, 2))
    ) {
        return "critical";
    }
    return cycle.some(hasLoss) ? "warning" : "stable";
}

function nodeBuckets(logs: NodeLog[]) {
    const count = 36;
    const start = Date.parse(logs[0]?.created_at);
    const width =
        (Date.parse(logs[logs.length - 1]?.created_at) - start) / count || 1;
    const buckets = groupBy(logs, ({ created_at }) =>
        String(
            Math.min(
                count - 1,
                Math.floor((Date.parse(created_at) - start) / width)
            )
        )
    );
    return Object.entries(buckets).map(([index, rows]) => {
        const lossy = rows.filter(hasLoss);
        const status: "UP" | "DOWN" | "DEGRADED_MEDIUM" =
            lossy.length === 0
                ? "UP"
                : lossy.length === rows.length
                  ? "DOWN"
                  : "DEGRADED_MEDIUM";
        return {
            time: start + Number(index) * width,
            status,
            rtt: meanRtt(rows),
            problems: Object.values(
                groupBy(
                    lossy,
                    ({ city, network }) => `${city ?? ""}|${network ?? ""}`
                )
            ).map((probeRows) => ({
                country: probeRows[0].country,
                city: probeRows[0].city,
                network: probeRows[0].network,
                loss: mean(probeRows.map(lossOf)) ?? 100,
                rtt: meanRtt(probeRows),
            })),
        };
    });
}
