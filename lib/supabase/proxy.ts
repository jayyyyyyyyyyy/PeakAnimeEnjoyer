import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { isProtectedPath } from "@/lib/auth/rules.mjs"

/**
 * Renews an expired session and saves the new cookies, which Server Components
 * cannot do. Pages and actions still check the user themselves.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
          // Stops shared caches from storing a response with session cookies.
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
        },
      },
    }
  )

  // Keep right after createServerClient: this is what renews the session.
  const { data } = await supabase.auth.getClaims()

  if (!data?.claims && request.method === "GET" && isProtectedPath(request.nextUrl.pathname)) {
    const { pathname, search } = request.nextUrl
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("next", `${pathname}${search}`)
    const redirect = NextResponse.redirect(loginUrl)
    // Carries over the removal of a session that is no longer valid.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    redirect.headers.set("Cache-Control", "private, no-store")
    return redirect
  }

  return response
}
