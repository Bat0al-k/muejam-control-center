import { NextResponse } from "next/server";

import { requireApiAuth } from "@/lib/server-auth";
import { PERMISSIONS } from "@/features/auth/permissions";
import { getStudioRecentActivity } from "@/features/studio/studio.service";

export async function GET() {
    try {
        const { denied } = await requireApiAuth({
            anyPermissions: [PERMISSIONS.STUDIO_VIEW, PERMISSIONS.STUDIO_LOGS_VIEW],
            forbiddenMessage: "Access forbidden: Studio activity logs are restricted to Developers.",
        });
        if (denied) return denied;

        const activity = await getStudioRecentActivity();

        return NextResponse.json({
            activity,
        });
    } catch (error) {
        console.error("Studio activity error:", error);

        return NextResponse.json(
            {
                message: "Failed to load Studio activity",
                error:
                    error instanceof Error
                        ? error.message
                        : "Unknown error",
            },
            {
                status: 500,
            },
        );
    }
}