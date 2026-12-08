import { Hono } from "hono";
import { healthRoute } from "./routes/health.ts";
import { httpLogsRoute, httpSummaryRoute } from "./routes/httpLogs.ts";
import { lighthouseLogsRoute } from "./routes/lighthouseLogs.ts";
import { locationsRoute } from "./routes/locations.ts";
import { nodeEventsRoute } from "./routes/nodeEvents.ts";
import { nodesRoute } from "./routes/nodes.ts";
import { outageReportsRoute } from "./routes/outageReports.ts";
import { nodeSummaryRoute, pingLogsRoute } from "./routes/pingLogs.ts";
import { statusSummaryRoute } from "./routes/statusSummary.ts";

export const app = new Hono()
    .basePath("/api")
    .get("/healthz", (c) => c.json({ ok: true }))
    .route("/", httpLogsRoute)
    .route("/", httpSummaryRoute)
    .route("/", pingLogsRoute)
    .route("/", nodeSummaryRoute)
    .route("/", locationsRoute)
    .route("/", lighthouseLogsRoute)
    .route("/", statusSummaryRoute)
    .route("/", outageReportsRoute)
    .route("/", healthRoute)
    .route("/", nodesRoute)
    .route("/", nodeEventsRoute)
    .onError((err, c) => {
        console.error("request failed", c.req.method, c.req.path, err);
        return c.text("Server Error", 500);
    });

export type AppType = typeof app;
