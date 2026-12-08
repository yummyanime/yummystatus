import { zValidator } from "@hono/zod-validator";
import { httpHourlyLogs, httpLogs } from "@yummystatus/db";
import { db } from "@yummystatus/db/client";
import { and, asc, eq, inArray, isNotNull, type SQL, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { ALLOWED_COUNTRIES } from "../../../domains.ts";
import { cache } from "../services/cache.ts";
import {
    countriesSchema,
    resolveTimeRange,
    timeRangeSchema,
} from "../services/timeRange.ts";

const querySchema = timeRangeSchema.extend({
    domain: z.string().optional(),
    countries: countriesSchema,
});

export const httpLogsRoute = new Hono().get(
    "/http-logs",
    zValidator("query", querySchema),
    cache,
    async (c) => {
        const query = c.req.valid("query");
        const { hourly, filter } = resolveTimeRange(query);
        const t = hourly ? httpHourlyLogs : httpLogs;

        const rows = await db
            .select({
                domain: t.domain,
                country: t.country,
                city: t.city,
                status_code: t.statusCode,
                created_at: t.createdAt,
                total_time: t.totalTime,
                download_time: t.downloadTime,
                first_byte_time: t.firstByteTime,
                dns_time: t.dnsTime,
                tls_time: t.tlsTime,
                tcp_time: t.tcpTime,
                server_timing: t.serverTiming,
            })
            .from(t)
            .where(
                and(
                    filter(t.createdAt),
                    isNotNull(t.city),
                    query.domain ? eq(t.domain, query.domain) : undefined,
                    query.countries
                        ? inArray(t.country, query.countries)
                        : undefined
                )
            )
            .orderBy(asc(t.createdAt));

        if (!query.domain) return c.json(rows);

        const logsByCountryCity: Record<
            string,
            Record<
                string,
                Omit<(typeof rows)[number], "domain" | "country" | "city">[]
            >
        > = {};
        for (const { domain, country, city, ...logData } of rows) {
            const byCity = logsByCountryCity[String(country)] ?? {};
            logsByCountryCity[String(country)] = byCity;
            const cityLogs = byCity[String(city)] ?? [];
            byCity[String(city)] = cityLogs;
            cityLogs.push(logData);
        }
        return c.json(logsByCountryCity);
    }
);

type SummaryRow = Record<"t" | "n", number> &
    Record<
        | "sum"
        | "total"
        | "status"
        | "dns"
        | "tcp"
        | "tls"
        | "firstByte"
        | "download",
        number | null
    > & { serverTiming: Record<string, number> | null };

export const httpSummaryRoute = new Hono().get(
    "/http-logs/summary",
    zValidator("query", timeRangeSchema),
    cache,
    async (c) => {
        const { hourly, filter } = resolveTimeRange(c.req.valid("query"));
        const t = hourly ? httpHourlyLogs : httpLogs;
        const { rows } = await db.execute<SummaryRow>(sql`
            WITH f AS (
                SELECT date_trunc('minute', created_at) AS b, *
                FROM ${t}
                WHERE ${and(
                    filter(t.createdAt),
                    isNotNull(t.city),
                    inArray(t.country, ALLOWED_COUNTRIES)
                )}
            ),
            st AS (
                SELECT b, jsonb_object_agg(key, v) AS s
                FROM (
                    SELECT f.b, e.key, round(avg(e.value::float8)::numeric, 1) AS v
                    FROM f, jsonb_each(
                        CASE WHEN jsonb_typeof(f.server_timing) = 'object'
                            THEN f.server_timing
                        END
                    ) AS e
                    WHERE jsonb_typeof(e.value) = 'number'
                    GROUP BY f.b, e.key
                ) AS x
                GROUP BY b
            )
            SELECT
                (extract(epoch FROM f.b) * 1000)::float8 AS t,
                sum(f.total_time) AS sum,
                count(f.total_time)::int AS n,
                ${avg("total_time")} AS total,
                (array_agg(f.status_code ORDER BY f.created_at, f.id))[1] AS status,
                ${avg("dns_time")} AS dns,
                ${avg("tcp_time")} AS tcp,
                ${avg("tls_time")} AS tls,
                ${avg("first_byte_time")} AS "firstByte",
                ${avg("download_time")} AS download,
                st.s AS "serverTiming"
            FROM f
            LEFT JOIN st ON st.b = f.b
            GROUP BY f.b, st.s
            ORDER BY f.b
        `);
        let sum = 0;
        let count = 0;
        const points = rows.map(({ sum: rowSum, n, ...point }) => {
            sum += rowSum ?? 0;
            count += n;
            return point;
        });
        return c.json({
            avgTotal: count ? Math.round((sum / count) * 10) / 10 : null,
            points,
        });
    }
);

function avg(column: string): SQL {
    return sql.raw(`round(avg(f.${column})::numeric, 1)::float8`);
}
