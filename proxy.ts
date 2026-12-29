import type { NextRequest } from "next/server"

import { updateSession } from "@/lib/supabase/proxy"

export function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  // Everything except static files.
  matcher: [
    "/((?!_next/static|_next/image|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
