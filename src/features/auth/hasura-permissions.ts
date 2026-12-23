import "server-only";

import { USER_ROLES, type UserRole } from "./roles";

export interface TablePermissionRule {
  select?: unknown;
  insert?: unknown;
  update?: unknown;
  delete?: unknown;
}

export interface HasuraRolePolicy {
  hasuraRole: string;
  description?: string;
  allowedTables: readonly string[];
  writableTables: readonly string[];
  forbiddenPrefixes: readonly string[];
  forbiddenMutations: readonly string[];
  tablePermissions?: Record<string, TablePermissionRule>;
  updatedAt?: string;
}

const DEFAULT_ROLE_POLICIES: Record<UserRole, HasuraRolePolicy> = {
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
      "libaray_book_reviews",
      "libaray_notifications",
      "libaray_user_sessions",
      "libaray_user_session_presence",
      "libaray_chapter_read_sessions",
      "auth_users",
      "auth_users_by_pk",
      "auth_users_aggregate",
      "auth_user_activity",
      "auth_user_activity_by_pk",
      "auth_role_permissions",
      "auth_role_permissions_by_pk",
    ],
    writableTables: [
      "libaray_Book",
      "libaray_Chapter",
      "libaray_Autor",
      "libaray_book_submissions",
      "libaray_book_reviews",
      "libaray_notifications",
      "libaray_user_sessions",
    ],
    forbiddenPrefixes: ["Voice_Studio_"],
    forbiddenMutations: [
      "insert_auth_users",
      "update_auth_users",
      "delete_auth_users",
      "insert_auth_role_permissions",
      "update_auth_role_permissions",
      "delete_auth_role_permissions",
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
      "libaray_book_reviews",
      "libaray_notifications",
      "libaray_user_sessions",
      "auth_users",
      "auth_users_by_pk",
      "auth_role_permissions",
      "auth_role_permissions_by_pk",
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
      "insert_libaray_book_reviews",
      "update_libaray_book_reviews",
      "delete_libaray_book_reviews",
      "insert_auth_role_permissions",
      "update_auth_role_permissions",
      "delete_auth_role_permissions",
      "insert_Voice_Studio_",
      "update_Voice_Studio_",
      "delete_Voice_Studio_",
    ],
  },
};

const GET_DB_ROLE_PERMISSIONS = /* GraphQL */ `
  query GetDbRolePermissions {
    auth_role_permissions {
      role
      description
      allowed_tables
      writable_tables
      forbidden_prefixes
      forbidden_mutations
      table_permissions
      updated_at
    }
  }
`;

interface RawDbRolePermissionRow {
  role: string;
  description: string | null;
  allowed_tables: unknown;
  writable_tables: unknown;
  forbidden_prefixes: unknown;
  forbidden_mutations: unknown;
  table_permissions: Record<string, TablePermissionRule> | null;
  updated_at: string;
}

const CACHE_TTL_MS = 60_000;
let cachedPolicies: Record<UserRole, HasuraRolePolicy> | null = null;
let cachedAt = 0;
let inflightLoad: Promise<Record<UserRole, HasuraRolePolicy>> | null = null;

function toStringArray(val: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(val)) return fallback;
  return val.map((item) => String(item ?? "").trim()).filter(Boolean);
}

async function fetchPoliciesFromDatabase(): Promise<
  Record<UserRole, HasuraRolePolicy>
> {
  const url = process.env.HASURA_GRAPHQL_URL;
  const adminSecret = process.env.HASURA_ADMIN_SECRET;

  if (!url || !adminSecret) {
    return DEFAULT_ROLE_POLICIES;
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({ query: GET_DB_ROLE_PERMISSIONS }),
      cache: "no-store",
    });

    if (!res.ok) {
      return cachedPolicies ?? DEFAULT_ROLE_POLICIES;
    }

    const json = (await res.json()) as {
      data?: { auth_role_permissions?: RawDbRolePermissionRow[] };
      errors?: Array<{ message: string }>;
    };

    const rows = json.data?.auth_role_permissions;
    if (!rows || rows.length === 0) {
      return cachedPolicies ?? DEFAULT_ROLE_POLICIES;
    }

    const nextPolicies: Record<UserRole, HasuraRolePolicy> = {
      ...DEFAULT_ROLE_POLICIES,
    };

    for (const row of rows) {
      if (
        row.role !== USER_ROLES.DEVELOPER &&
        row.role !== USER_ROLES.ADMIN &&
        row.role !== USER_ROLES.AUTHOR
      ) {
        continue;
      }

      const roleKey = row.role as UserRole;
      const fallback = DEFAULT_ROLE_POLICIES[roleKey];
      nextPolicies[roleKey] = {
        hasuraRole: row.role,
        description: row.description ?? undefined,
        allowedTables: toStringArray(row.allowed_tables, fallback.allowedTables),
        writableTables: toStringArray(
          row.writable_tables,
          fallback.writableTables
        ),
        forbiddenPrefixes: toStringArray(
          row.forbidden_prefixes,
          fallback.forbiddenPrefixes
        ),
        forbiddenMutations: toStringArray(
          row.forbidden_mutations,
          fallback.forbiddenMutations
        ),
        tablePermissions: row.table_permissions ?? undefined,
        updatedAt: row.updated_at,
      };
    }

    cachedPolicies = nextPolicies;
    cachedAt = Date.now();
    return nextPolicies;
  } catch {
    return cachedPolicies ?? DEFAULT_ROLE_POLICIES;
  }
}

/**
 * Loads role permissions directly from `auth.role_permissions` in PostgreSQL / Hasura
 * (with a short in-memory TTL cache to avoid duplicate round-trips per request).
 */
export async function getRolePoliciesFromDatabase(
  forceRefresh = false
): Promise<Record<UserRole, HasuraRolePolicy>> {
  if (
    !forceRefresh &&
    cachedPolicies &&
    Date.now() - cachedAt < CACHE_TTL_MS
  ) {
    return cachedPolicies;
  }

  if (!inflightLoad) {
    inflightLoad = fetchPoliciesFromDatabase().finally(() => {
      inflightLoad = null;
    });
  }

  return inflightLoad;
}

export async function getRolePolicyForRole(
  role: UserRole
): Promise<HasuraRolePolicy> {
  const policies = await getRolePoliciesFromDatabase();
  return policies[role] ?? DEFAULT_ROLE_POLICIES[role];
}

export async function assertGraphQLOperationAllowedForRole(
  role: UserRole,
  query: string
): Promise<void> {
  if (role === USER_ROLES.DEVELOPER) {
    return;
  }

  const policy = await getRolePolicyForRole(role);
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
