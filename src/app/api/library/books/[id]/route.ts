import { NextRequest, NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/features/auth/permissions";
import {
    deleteLibraryBook,
    updateBookReviewStatus,
} from "@/features/library/library.service";

const ALLOWED_STATUSES = [
    "approved",
    "pending_review",
    "rejected",
    "edit_requested",
    "draft",
];

async function authorize(required: string[]) {
    const auth = await getCurrentAuth();
    if (!auth) {
        return NextResponse.json(
            { message: "Authentication required" },
            { status: 401 },
        );
    }

    const permissions: readonly string[] = ROLE_PERMISSIONS[auth.role] ?? [];
    if (!required.some((p) => permissions.includes(p))) {
        return NextResponse.json({ message: "Access forbidden" }, { status: 403 });
    }

    return null;
}

export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } },
) {
    try {
        const denied = await authorize([
            PERMISSIONS.BOOKS_APPROVE,
            PERMISSIONS.BOOKS_REVIEW,
        ]);
        if (denied) return denied;

        const body = (await request.json().catch(() => ({}))) as {
            status?: string;
        };
        const status = (body.status || "").trim();

        if (!ALLOWED_STATUSES.includes(status)) {
            return NextResponse.json(
                { message: `Invalid status. Allowed: ${ALLOWED_STATUSES.join(", ")}` },
                { status: 400 },
            );
        }

        const updated = await updateBookReviewStatus(params.id, status);
        if (!updated) {
            return NextResponse.json({ message: "Book not found" }, { status: 404 });
        }

        return NextResponse.json({ book: updated });
    } catch (error) {
        console.error("Library book PATCH error:", error);
        return NextResponse.json(
            {
                message: "Failed to update book status",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}

export async function DELETE(
    _request: NextRequest,
    { params }: { params: { id: string } },
) {
    try {
        const denied = await authorize([
            PERMISSIONS.BOOKS_APPROVE,
            PERMISSIONS.BOOKS_REJECT,
        ]);
        if (denied) return denied;

        const deleted = await deleteLibraryBook(params.id);
        if (!deleted) {
            return NextResponse.json({ message: "Book not found" }, { status: 404 });
        }

        return NextResponse.json({ book: deleted });
    } catch (error) {
        console.error("Library book DELETE error:", error);
        return NextResponse.json(
            {
                message: "Failed to delete book",
                error: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 },
        );
    }
}
