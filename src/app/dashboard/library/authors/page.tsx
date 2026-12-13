import { redirect } from "next/navigation";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { resolveOrCreateAuthorIdForUser } from "@/features/library/library.service";

export default async function AuthorsPage() {
  const auth = await getCurrentAuth();

  if (auth?.role === USER_ROLES.AUTHOR) {
    const { authorId } = await resolveOrCreateAuthorIdForUser(auth.userId);
    if (authorId) {
      redirect(`/dashboard/library/authors/${authorId}`);
    }
    redirect("/dashboard/library/messages");
  }

  redirect("/dashboard/library/users");
}
