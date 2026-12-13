import { getCurrentAuth, hasPermission } from "@/lib/server-auth";
import { PERMISSIONS } from "@/features/auth/permissions";
import { USER_ROLES } from "@/features/auth/roles";
import { resolveOrCreateAuthorIdForUser } from "@/features/library/library.service";
import { executeGraphQL } from "@/graphql/client";
import { redirect } from "next/navigation";
import { LibraryLayoutClient } from "./LibraryLayoutClient";

const GET_LIBRARY_LAYOUT_USER = /* GraphQL */ `
  query GetLibraryLayoutUser($id: uuid!) {
    auth_users_by_pk(id: $id) {
      id
      display_name
      email
    }
  }
`;

export default async function LibraryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getCurrentAuth();

  if (!auth) {
    redirect("/login");
  }

  if (!hasPermission(auth.role, PERMISSIONS.LIBRARY_VIEW)) {
    redirect("/unauthorized");
  }

  let authorId: string | null = null;
  let userName: string | null = null;
  let userEmail: string | null = null;

  if (auth.role === USER_ROLES.AUTHOR) {
    const resolved = await resolveOrCreateAuthorIdForUser(auth.userId);
    authorId = resolved.authorId;
    userName = resolved.displayName;
    userEmail = resolved.email;
  } else {
    try {
      const res = await executeGraphQL<{
        auth_users_by_pk: {
          id: string;
          display_name: string | null;
          email: string | null;
        } | null;
      }>(GET_LIBRARY_LAYOUT_USER, { id: auth.userId });
      userName = res.auth_users_by_pk?.display_name ?? null;
      userEmail = res.auth_users_by_pk?.email ?? null;
    } catch {
      // Non-blocking fallback
    }
  }

  return (
    <LibraryLayoutClient
      userRole={auth.role}
      authorId={authorId}
      userName={userName}
      userEmail={userEmail}
    >
      {children}
    </LibraryLayoutClient>
  );
}
