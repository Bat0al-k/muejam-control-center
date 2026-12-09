import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { searchLibraryUsersByEmail } from "@/features/library/library.service";

export async function GET(request: NextRequest) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        const canSearchAll =
            auth.role === USER_ROLES.DEVELOPER || auth.role === USER_ROLES.ADMIN;

        if (!canSearchAll) {
            return NextResponse.json(
                { message: "Only admins and developers can search author emails." },
                { status: 403 },
            );
        }

        const { searchParams } = new URL(request.url);
        const q = searchParams.get("q") || "";
        const limit = Math.min(
            Math.max(parseInt(searchParams.get("limit") || "15", 10) || 15, 1),
            30,
        );

        const items = await searchLibraryUsersByEmail(q, limit);
        return NextResponse.json({ items });
    } catch (error) {
        console.error("Library author email search error:", error);
        return NextResponse.json(
            {
                message: "Failed to search author emails",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}
