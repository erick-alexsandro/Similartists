import { NextResponse } from "next/server";

export function middleware(request) {
  if (request.nextUrl.hostname === "similartists.vercel.app") {
    return NextResponse.redirect(
      `https://similartists.netlify.app${request.nextUrl.pathname}${request.nextUrl.search}`,
      301
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/:path*",
};
