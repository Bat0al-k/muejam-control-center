
import { NextResponse } from "next/server";

import { requireApiAuth } from "@/lib/server-auth";
import { PERMISSIONS } from "@/features/auth/permissions";
import { getStudioActivityUsers } from "@/features/studio/studio.service";

export async function GET() {
    try {
        const { denied } = await requireApiAuth({
            anyPermissions: [PERMISSIONS.STUDIO_VIEW, PERMISSIONS.STUDIO_LOGS_VIEW],
            forbiddenMessage: "Access forbidden: Studio user activity is restricted to Developers.",
        });
        if (denied) return denied;

        const users = await getStudioActivityUsers();

        return NextResponse.json({ users });
    } catch (error) {
        console.error("Studio activity users error:", error);

        return NextResponse.json(
            { message: "Failed to load Studio activity users" },
            { status: 500 },
        );
    }
}