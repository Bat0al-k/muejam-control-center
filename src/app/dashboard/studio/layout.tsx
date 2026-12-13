import { getCurrentAuth, hasPermission } from "@/lib/server-auth";
import { PERMISSIONS } from "@/features/auth/permissions";
import { executeGraphQL } from "@/graphql/client";
import { redirect } from "next/navigation";
import { StudioLayoutClient } from "./StudioLayoutClient";

const GET_LAYOUT_USER = /* GraphQL */ `
  query GetStudioLayoutUser($id: uuid!) {
    auth_users_by_pk(id: $id) {
      id
      display_name
      email
    }
  }
`;

export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getCurrentAuth();

  if (!auth) {
    redirect("/login");
  }

  // Sub Admin and Author have zero access to Voice Studio -> redirect to Library Dashboard
  if (!hasPermission(auth.role, PERMISSIONS.STUDIO_VIEW)) {
    redirect("/dashboard/library");
  }

  let userName: string | null = null;
  let userEmail: string | null = null;
  try {
    const res = await executeGraphQL<{
      auth_users_by_pk: {
        id: string;
        display_name: string | null;
        email: string | null;
      } | null;
    }>(GET_LAYOUT_USER, { id: auth.userId });
    userName = res.auth_users_by_pk?.display_name ?? null;
    userEmail = res.auth_users_by_pk?.email ?? null;
  } catch {
    // Non-blocking fallback
  }

  return (
    <StudioLayoutClient
      userRole={auth.role}
      userName={userName}
      userEmail={userEmail}
    >
      {children}
    </StudioLayoutClient>
  );
}
