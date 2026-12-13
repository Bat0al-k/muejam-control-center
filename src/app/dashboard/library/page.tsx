import { getCurrentAuth, hasPermission } from "@/lib/server-auth";
import { PERMISSIONS } from "@/features/auth/permissions";
import { USER_ROLES } from "@/features/auth/roles";
import { resolveOrCreateAuthorIdForUser } from "@/features/library/library.service";
import { LibraryConsole } from "@/components/library/LibraryConsole";
import { redirect } from "next/navigation";

export default async function LibraryPage() {
  const auth = await getCurrentAuth();

  if (!auth) {
    redirect("/login");
  }

  if (!hasPermission(auth.role, PERMISSIONS.LIBRARY_VIEW)) {
    redirect("/unauthorized");
  }

  if (auth.role === USER_ROLES.AUTHOR) {
    const { authorId } = await resolveOrCreateAuthorIdForUser(auth.userId);
    if (authorId) {
      redirect(`/dashboard/library/authors/${authorId}`);
    }
    redirect("/dashboard/library/messages");
  }

  return <LibraryConsole />;
}
