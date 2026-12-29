export function normalizeInviteCode(input: unknown): string | null
export function buildInvitePath(code: string): string
export function getSafeRedirectPath(next: unknown, fallback?: string): string
export function getMembershipErrorMessage(
  error: { message?: string | null } | null | undefined,
  fallback?: string
): string
