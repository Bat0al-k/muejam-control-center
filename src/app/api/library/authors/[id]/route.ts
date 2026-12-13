import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth, getCurrentAuthToken } from "@/lib/server-auth";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { USER_ROLES } from "@/features/auth/roles";
import {
    getLibraryAuthorProfile,
    updateLibraryAuthorProfile,
} from "@/features/library/library.service";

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

        const userToken = await getCurrentAuthToken();
        const profile = await getLibraryAuthorProfile(authorId, {
            role: auth.role,
            userToken,
        });
        if (!profile) {
            return NextResponse.json(
                { message: "Author not found" },
                { status: 404 },
            );
        }

        // Author role can ONLY access their own author profile
        if (
            auth.role === USER_ROLES.AUTHOR &&
            profile.author.userId !== auth.userId
        ) {
            return NextResponse.json(
                { message: "You can only access your own author profile." },
                { status: 403 },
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

export async function PATCH(
    request: NextRequest,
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
        if (!permissions.includes(PERMISSIONS.AUTHORS_PROFILE_EDIT)) {
            return NextResponse.json(
                { message: "Access forbidden: you cannot edit author profiles." },
                { status: 403 },
            );
        }

        const body = (await request.json().catch(() => ({}))) as Record<
            string,
            unknown
        >;

        // Strictly reject any attempt by Sub Admin to modify user roles, permissions, or account credentials
        const forbiddenKeys = [
            "role",
            "defaultRole",
            "default_role",
            "permissions",
            "disabled",
            "email",
            "password",
            "userId",
            "user_id",
        ];
        if (
            auth.role !== USER_ROLES.DEVELOPER &&
            forbiddenKeys.some((k) => k in body)
        ) {
            return NextResponse.json(
                {
                    message:
                        "Access forbidden: Sub Admin cannot modify user roles, permissions, or account settings.",
                },
                { status: 403 },
            );
        }

        const name = typeof body.name === "string" ? body.name.trim() : undefined;
        const bio = typeof body.bio === "string" ? body.bio : undefined;
        const imageUrl =
            body.imageUrl === null
                ? null
                : typeof body.imageUrl === "string"
                  ? body.imageUrl
                  : undefined;

        if (name !== undefined && !name) {
            return NextResponse.json(
                { message: "Author name cannot be empty." },
                { status: 400 },
            );
        }

        const userToken = await getCurrentAuthToken();
        const updated = await updateLibraryAuthorProfile(
            params.id,
            { name, bio, imageUrl },
            { role: auth.role, userToken },
        );

        if (!updated) {
            return NextResponse.json(
                { message: "Author not found" },
                { status: 404 },
            );
        }

        return NextResponse.json({
            success: true,
            author: updated,
        });
    } catch (error) {
        console.error("Library author profile PATCH error:", error);
        return NextResponse.json(
            {
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to update author profile",
            },
            { status: 500 },
        );
    }
}
