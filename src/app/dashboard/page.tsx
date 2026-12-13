import { redirect } from "next/navigation";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { resolveOrCreateAuthorIdForUser } from "@/features/library/library.service";

export default async function DashboardPage() {
    const auth = await getCurrentAuth();

    if (!auth) {
        redirect("/login");
    }

    // Developer has access to everything (Studio & Library), defaults to Studio console
    if (auth.role === USER_ROLES.DEVELOPER) {
        redirect("/dashboard/studio");
    }

    // Author lands directly on their own Author page
    if (auth.role === USER_ROLES.AUTHOR) {
        const { authorId } = await resolveOrCreateAuthorIdForUser(auth.userId);
        if (authorId) {
            redirect(`/dashboard/library/authors/${authorId}`);
        }
        redirect("/dashboard/library/messages");
    }

    // Admin (Sub-admin) accesses the Library dashboard
    redirect("/dashboard/library");
}
