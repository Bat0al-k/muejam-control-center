import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { getLibraryAuthorProfile } from "@/features/library/library.service";

export async function GET(
    _request: NextRequest,
    { params }: { params: { id: string } },
) {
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
            !permissions.includes(PERMISSIONS.LIBRARY_VIEW) &&
            !permissions.includes(PERMISSIONS.BOOKS_VIEW_ALL)
        ) {
            return NextResponse.json(
                { message: "Access forbidden" },
                { status: 403 },
            );
        }

        const authorId = params.id;
        if (!authorId) {
            return NextResponse.json(
                { message: "Author ID is required" },
                { status: 400 },
            );
        }

        const profile = await getLibraryAuthorProfile(authorId);
        if (!profile) {
            return NextResponse.json(
                { message: "Author not found" },
                { status: 404 },
            );
        }

        return NextResponse.json(profile);
    } catch (error) {
        console.error("Library author profile GET error:", error);
        return NextResponse.json(
            {
                message: "Failed to load author profile",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}
