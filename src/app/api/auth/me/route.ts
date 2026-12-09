import { NextResponse } from "next/server";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { ROLE_PERMISSIONS } from "@/features/auth/permissions";
import { executeGraphQL } from "@/graphql/client";

const GET_AUTH_ME_USER = /* GraphQL */ `
  query GetAuthMeUser($id: uuid!) {
    auth_users_by_pk(id: $id) {
      id
      email
      display_name
      user_auth {
        id
        name
        image_url
      }
    }
  }
`;

export async function GET() {
    try {
        const auth = await getCurrentAuth();

        if (!auth) {
            return NextResponse.json(
                { authenticated: false, user: null },
                { status: 401 }
            );
        }

        const isDeveloper = auth.role === USER_ROLES.DEVELOPER;
        const isAdmin =
            auth.role === USER_ROLES.DEVELOPER || auth.role === USER_ROLES.ADMIN;
        const permissions = ROLE_PERMISSIONS[auth.role] ?? [];

        let email: string | null = null;
        let displayName: string | null = null;
        let authorId: string | null = null;
        let authorName: string | null = null;

        try {
            const res = await executeGraphQL<{
                auth_users_by_pk: {
                    id: string;
                    email: string | null;
                    display_name: string | null;
                    user_auth: {
                        id: string;
                        name: string | null;
                        image_url: string | null;
                    }[];
                } | null;
            }>(GET_AUTH_ME_USER, { id: auth.userId });

            const dbUser = res.auth_users_by_pk;
            if (dbUser) {
                email = dbUser.email ?? null;
                authorId = dbUser.user_auth?.[0]?.id ?? null;
                authorName = dbUser.user_auth?.[0]?.name ?? null;
                displayName = dbUser.display_name ?? authorName ?? email;
            }
        } catch (err) {
            console.error("Auth me user lookup failed:", err);
        }

        return NextResponse.json({
            authenticated: true,
            user: {
                id: auth.userId,
                role: auth.role,
                isDeveloper,
                isAdmin,
                email,
                displayName,
                authorId,
                authorName,
                permissions,
            },
        });
    } catch (error) {
        console.error("Auth me error:", error);

        return NextResponse.json(
            { message: "Failed to resolve session." },
            { status: 500 }
        );
    }
}
