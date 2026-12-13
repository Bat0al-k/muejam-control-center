import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth, getCurrentAuthToken } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { getLibraryUserDetails } from "@/features/library/library.service";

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
        if (!permissions.includes(PERMISSIONS.USERS_VIEW)) {
            return NextResponse.json(
                { message: "Access forbidden" },
                { status: 403 },
            );
        }

        const userId = params.id;
        if (!userId) {
            return NextResponse.json(
                { message: "User ID is required" },
                { status: 400 },
            );
        }

        const userToken = await getCurrentAuthToken();
        const details = await getLibraryUserDetails(userId, {
            role: auth.role,
            userToken,
        });
        if (!details) {
            return NextResponse.json(
                { message: "Library user not found" },
                { status: 404 },
            );
        }

        return NextResponse.json(details);
    } catch (error) {
        console.error("Library user details GET error:", error);
        return NextResponse.json(
            { message: "Failed to load Library user details" },
            { status: 500 },
        );
    }
}

async function forbidUserMutation() {
    const auth = await getCurrentAuth();
    if (!auth) {
        return NextResponse.json(
            { message: "Authentication required" },
            { status: 401 },
        );
    }
    if (auth.role !== USER_ROLES.DEVELOPER) {
        return NextResponse.json(
            { message: "Permission denied. Only developers can modify user roles or accounts." },
            { status: 403 },
        );
    }
    return NextResponse.json(
        { message: "Use /api/library/users for user updates." },
        { status: 405 },
    );
}

export async function PATCH() {
    return forbidUserMutation();
}

export async function DELETE() {
    return forbidUserMutation();
}

