import { USER_ROLES, type UserRole } from "./roles";

export interface HasuraRolePolicy {
  hasuraRole: string;
  allowedTables: readonly string[];
  writableTables: readonly string[];
  forbiddenPrefixes: readonly string[];
  forbiddenMutations: readonly string[];
}

export const HASURA_ROLE_POLICIES: Record<UserRole, HasuraRolePolicy> = {
  [USER_ROLES.DEVELOPER]: {
    hasuraRole: "admin",
    allowedTables: ["*"],
    writableTables: ["*"],
    forbiddenPrefixes: [],
    forbiddenMutations: [],
  },
  [USER_ROLES.ADMIN]: {
    hasuraRole: "sub_admin",
    allowedTables: [
      "libaray_Book",
      "libaray_Book_by_pk",
      "libaray_Book_aggregate",
      "libaray_Chapter",
      "libaray_Category",
      "libaray_Autor",
      "libaray_Autor_by_pk",
      "libaray_Autor_aggregate",
      "libaray_book_submissions",
      "libaray_book_review_cycles",
      "libaray_notifications",
      "libaray_user_sessions",
      "libaray_user_session_presence",
      "libaray_chapter_read_sessions",
      "auth_users",
      "auth_users_by_pk",
      "auth_users_aggregate",
      "auth_user_activity",
      "auth_user_activity_by_pk",
    ],
    writableTables: [
      "libaray_Book",
      "libaray_Chapter",
      "libaray_Autor",
      "libaray_book_submissions",
      "libaray_book_review_cycles",
      "libaray_notifications",
      "libaray_user_sessions",
    ],
    forbiddenPrefixes: ["Voice_Studio_"],
    forbiddenMutations: [
      "insert_auth_users",
      "update_auth_users",
      "delete_auth_users",
      "insert_Voice_Studio_",
      "update_Voice_Studio_",
      "delete_Voice_Studio_",
    ],
  },
  [USER_ROLES.AUTHOR]: {
    hasuraRole: "author",
    allowedTables: [
      "libaray_Book",
      "libaray_Book_by_pk",
      "libaray_Chapter",
      "libaray_Category",
      "libaray_Autor",
      "libaray_Autor_by_pk",
      "libaray_book_submissions",
      "libaray_book_review_cycles",
      "libaray_notifications",
      "libaray_user_sessions",
      "auth_users",
      "auth_users_by_pk",
    ],
    writableTables: [
      "libaray_Book",
      "libaray_Chapter",
      "libaray_Autor",
      "libaray_book_submissions",
      "libaray_notifications",
      "libaray_user_sessions",
    ],
    forbiddenPrefixes: ["Voice_Studio_"],
    forbiddenMutations: [
      "insert_auth_users",
      "update_auth_users",
      "delete_auth_users",
      "delete_libaray_Book",
      "insert_libaray_book_review_cycles",
      "insert_Voice_Studio_",
      "update_Voice_Studio_",
      "delete_Voice_Studio_",
    ],
  },
};

export function assertGraphQLOperationAllowedForRole(
  role: UserRole,
  query: string
): void {
  if (role === USER_ROLES.DEVELOPER) {
    return;
  }

  const policy = HASURA_ROLE_POLICIES[role];
  for (const prefix of policy.forbiddenPrefixes) {
    if (query.includes(prefix)) {
      throw new Error(
        `HASURA_PERMISSION_DENIED: Role "${policy.hasuraRole}" cannot access "${prefix}*" resources.`
      );
    }
  }

  const isMutation = /^\s*mutation\b/im.test(query);
  if (isMutation) {
    for (const forbiddenMutation of policy.forbiddenMutations) {
      if (query.includes(forbiddenMutation)) {
        throw new Error(
          `HASURA_PERMISSION_DENIED: Role "${policy.hasuraRole}" cannot execute "${forbiddenMutation}".`
        );
      }
    }
  }
}
