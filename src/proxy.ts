import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Refreshes the Supabase session cookie and performs an optimistic redirect
// for the admin area. Real authorisation happens server-side in every admin
// layout, page and server action, and in database RLS policies.
// Self-contained demo (no Supabase configured): sessions are a signed cookie
// that server code verifies; the proxy only checks that one is present.
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true" || !process.env.NEXT_PUBLIC_SUPABASE_URL;

export async function proxy(request: NextRequest) {
  // Pass the requested path on to server components (always overwritten here, never
  // trusted from the client), so admin layouts can send people back to a deep link
  // — such as a scanned rental pass — after they sign in.
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-pathname", request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
  };
  let response = forward();
  if (DEMO) return guard(request, Boolean(request.cookies.get("gr_demo_session")?.value), response);
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = forward();
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims();
  return guard(request, Boolean(data?.claims?.sub), response);
}

function guard(request: NextRequest, signedIn: boolean, response: NextResponse) {
  const path = request.nextUrl.pathname;

  if (path.startsWith("/admin") && !path.startsWith("/admin/login") && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (path.startsWith("/account") && !path.startsWith("/account/login") && !path.startsWith("/account/signup") && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/account/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|images/|icons/|favicon.ico|manifest.webmanifest|sw.js|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif)$).*)"],
};
