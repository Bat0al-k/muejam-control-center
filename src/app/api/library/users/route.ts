import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth, getCurrentAuthToken } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { getLibraryUsers } from "@/features/library/library.service";
import {
    updateStudioUser,
    deleteStudioUser,
} from "@/features/studio/studio.service";

export async function GET() {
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

        const userToken = await getCurrentAuthToken();
        const data = await getLibraryUsers({
            role: auth.role,
            userToken,
        });

        return NextResponse.json({
            ...data,
            currentUser: {
                id: auth.userId,
                role: auth.role,
                isDeveloper: auth.role === USER_ROLES.DEVELOPER,
            },
        });
    } catch (error) {
        console.error("Library users GET error:", error);

        return NextResponse.json(
            { message: "Failed to load Library users" },
            { status: 500 },
        );
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        if (auth.role !== USER_ROLES.DEVELOPER) {
            return NextResponse.json(
                { message: "Permission denied. Only developers can edit users." },
                { status: 403 },
            );
        }

        const body = await request.json();
        const {
            id,
            displayName,
            email,
            phoneNumber,
            emailVerified,
            disabled,
            defaultRole,
            product,
        } = body;

        if (!id || typeof id !== "string") {
            return NextResponse.json(
                { message: "Valid user ID is required." },
                { status: 400 },
            );
        }

        const updatedUser = await updateStudioUser(id, {
            displayName: typeof displayName === "string" ? displayName.trim() : undefined,
            email: typeof email === "string" ? email.trim().toLowerCase() : undefined,
            phoneNumber:
                phoneNumber !== undefined
                    ? phoneNumber
                        ? String(phoneNumber).trim()
                        : null
                    : undefined,
            emailVerified: typeof emailVerified === "boolean" ? emailVerified : undefined,
            disabled: typeof disabled === "boolean" ? disabled : undefined,
            defaultRole: typeof defaultRole === "string" ? defaultRole : undefined,
            product:
                product === "studio" || product === "library"
                    ? product
                    : "library",
        });

        return NextResponse.json({
            message: "Library user updated successfully.",
            user: updatedUser,
        });
    } catch (error) {
        console.error("Library users PATCH error:", error);

        return NextResponse.json(
            {
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to update Library user.",
            },
            { status: 500 },
        );
    }
}

export async function POST() {
    const auth = await getCurrentAuth();
    if (!auth) {
        return NextResponse.json(
            { message: "Authentication required" },
            { status: 401 },
        );
    }
    if (auth.role !== USER_ROLES.DEVELOPER) {
        return NextResponse.json(
            { message: "Permission denied. Only developers can create admin or user accounts." },
            { status: 403 },
        );
    }
    return NextResponse.json(
        { message: "User provisioning endpoint is not enabled." },
        { status: 405 },
    );
}

export async function PUT() {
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
        { message: "Use PATCH to update a user." },
        { status: 405 },
    );
}

export async function DELETE(request: NextRequest) {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { message: "Authentication required" },
                { status: 401 },
            );
        }

        if (auth.role !== USER_ROLES.DEVELOPER) {
            return NextResponse.json(
                { message: "Permission denied. Only developers can delete users." },
                { status: 403 },
            );
        }

        const { searchParams } = new URL(request.url);
        let id = searchParams.get("id");

        if (!id) {
            try {
                const body = await request.json();
                id = body.id;
            } catch {
                // query param check above is sufficient
            }
        }

        if (!id || typeof id !== "string") {
            return NextResponse.json(
                { message: "Valid user ID is required." },
                { status: 400 },
            );
        }

        if (auth.userId === id) {
            return NextResponse.json(
                { message: "You cannot delete your own active developer account." },
                { status: 400 },
            );
        }

        const deleted = await deleteStudioUser(id);

        return NextResponse.json({
            message: "Library user deleted successfully.",
            id: deleted.id,
        });
    } catch (error) {
        console.error("Library users DELETE error:", error);

        return NextResponse.json(
            {
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to delete Library user.",
            },
            { status: 500 },
        );
    }
}

