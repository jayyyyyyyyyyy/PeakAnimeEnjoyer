export const PASSWORD_HINT: string
export function getEmailProblem(email: string): string | null
export function getNewPasswordProblem(password: string): string | null
export function getAuthErrorMessage(error: unknown): string
export function buildConfirmUrl(origin: string, next: string): string
export function isProtectedPath(pathname: string): boolean
