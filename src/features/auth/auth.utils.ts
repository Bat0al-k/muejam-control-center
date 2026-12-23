/**
 * Parses a database timestamp string into UTC epoch milliseconds.
 *
 * Postgres `timestamp` (without time zone) columns return naive strings such as
 * `"2026-12-23T21:36:00.123"` with no timezone suffix. In non-UTC server
 * timezones (e.g. Africa/Cairo UTC+2), `new Date(...)` interprets them as local
 * time, shifting expiration checks by the local UTC offset.
 */
export function parseUtcTimestampMs(
    value: string | null | undefined
): number {
    if (!value) return Number.NaN;
    const normalized = value.trim().replace(" ", "T");
    const hasTimezone = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(normalized);
    return new Date(hasTimezone ? normalized : `${normalized}Z`).getTime();
}

/**
 * Perform client-side and server-side logout:
 * - Calls `/api/auth/logout` to clear HttpOnly session cookies.
 * - Clears client-side localStorage.
 * - Hard navigates to `/login` to reset all in-memory React/Next.js cache state.
 */
export async function logout(): Promise<void> {
    try {
        await fetch("/api/auth/logout", {
            method: "POST",
        });
    } catch (error) {
        console.error("Logout request failed:", error);
    } finally {
        if (typeof window !== "undefined") {
            try {
                localStorage.removeItem("user");
                sessionStorage.clear();
            } catch {
                // Ignore storage access errors in restricted environments
            }
            window.location.replace("/login");
        }
    }
}
