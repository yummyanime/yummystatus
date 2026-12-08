import type { MiddlewareHandler } from "hono";

const TTL_MS = 30_000;
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;

type Entry = { expiresAt: number; size: number; body: Promise<string> };

const entries = new Map<string, Entry>();
let totalBytes = 0;

export const cache: MiddlewareHandler = async (c, next) => {
    const key = c.req.url;
    const hit = entries.get(key);
    if (hit && hit.expiresAt > Date.now()) {
        return c.newResponse(await hit.body, 200, {
            "Content-Type": "application/json",
        });
    }
    if (hit) {
        remove(key);
    }

    const entry: Entry = {
        expiresAt: Infinity,
        size: 0,
        body: next().then(() => {
            if (!c.res.ok) {
                throw new Error(`not cacheable: ${c.res.status}`);
            }
            return c.res.clone().text();
        }),
    };
    entries.set(key, entry);
    entry.body.then(
        (body) => {
            if (body.length > MAX_ENTRY_BYTES) {
                return remove(key);
            }
            entry.expiresAt = Date.now() + TTL_MS;
            entry.size = body.length;
            totalBytes += entry.size;
            for (const [oldKey, old] of entries) {
                if (totalBytes <= MAX_TOTAL_BYTES) {
                    break;
                }
                if (old.size && oldKey !== key) {
                    remove(oldKey);
                }
            }
        },
        () => remove(key)
    );
    await entry.body.catch(() => undefined);
};

function remove(key: string): void {
    totalBytes -= entries.get(key)?.size ?? 0;
    entries.delete(key);
}
