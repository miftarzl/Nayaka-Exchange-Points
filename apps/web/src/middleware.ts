import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "nayaka_session";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get(SESSION_COOKIE)?.value);

  if (hasSession) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/dashboard/partner")) {
    return NextResponse.redirect(new URL("/partner/login", req.url));
  }
  if (
    pathname.startsWith("/dashboard/admin") ||
    pathname.startsWith("/dashboard/superadmin")
  ) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  if (pathname.startsWith("/dashboard/user")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
