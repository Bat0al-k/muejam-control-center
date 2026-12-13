import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import {
    getLibraryOverview,
    updateBookReviewStatus,
    type LibraryOverviewDateFilter,
} from "@/features/library/library.service";

function buildDateFilter(range: string | null): LibraryOverviewDateFilter | undefined {
    if (!range || range === "all") return undefined;

    const now = new Date();
    let start: Date;
    let end: Date = now;

    if (range === "7d") {
        start = new Date(now);
        start.setUTCDate(start.getUTCDate() - 7);
    } else if (range === "30d") {
        start = new Date(now);
        start.setUTCDate(start.getUTCDate() - 30);
    } else if (range === "this_month") {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    } else if (range === "prev_month") {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
        end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    } else {
        return undefined;
    }

    return {
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        startTimestamp: start.toISOString(),
        endTimestamp: end.toISOString(),
    };
}

export async function GET(request: NextRequest) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        const permissions = ROLE_PERMISSIONS[auth.role] ?? [];
        if (!permissions.includes(PERMISSIONS.BOOKS_VIEW_ALL)) {
            return NextResponse.json(
                { message: "Access forbidden: Library overview is restricted to admins." },
                { status: 403 },
            );
        }

        const { searchParams } = new URL(request.url);
        const range = searchParams.get("range");
        const dateFilter = buildDateFilter(range);

        const data = await getLibraryOverview(dateFilter);
        return NextResponse.json(data);
    } catch (error) {
        console.error("Library overview GET error:", error);
        return NextResponse.json(
            {
                message: "Failed to load Library overview",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}

export async function PATCH(request: Request) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        const permissions = ROLE_PERMISSIONS[auth.role] ?? [];
        if (
            !permissions.includes(PERMISSIONS.BOOKS_APPROVE) &&
            !permissions.includes(PERMISSIONS.BOOKS_REJECT) &&
            !permissions.includes(PERMISSIONS.BOOKS_REVIEW)
        ) {
            return NextResponse.json(
                { message: "Access forbidden: only library reviewers can change book status." },
                { status: 403 },
            );
        }

        const body = await request.json();
        const { id, status } = body;

        const ALLOWED_STATUSES = [
            "approved",
            "pending_review",
            "rejected",
            "edit_requested",
            "draft",
        ];

        if (!id || !status || !ALLOWED_STATUSES.includes(String(status))) {
            return NextResponse.json(
                { message: "Missing book id or invalid status" },
                { status: 400 },
            );
        }

        const updated = await updateBookReviewStatus(id, status);

        return NextResponse.json({
            success: true,
            updated,
        });
    } catch (error) {
        console.error("Library book status PATCH error:", error);
        return NextResponse.json(
            {
                message: "Failed to update book review status",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}
