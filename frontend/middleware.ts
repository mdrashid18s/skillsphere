import { NextResponse, type NextRequest } from "next/server";
import { SIGNED_IN_COOKIE } from "@/utils/area";
import { SECTION_SITES, sectionForHost, sectionForPath, sectionOrigin } from "@/utils/sectionSites";

/**
 * One address for every role: /dashboard/…. Staff (cookie ss_area=admin, see utils/area.ts) are
 * served the admin panel's screens from app/super-admin; students get app/dashboard. The address bar
 * keeps /dashboard/… either way. Old /super-admin/… links (bookmarks, emails) move to /dashboard/….
 * This only picks the screens; the API checks every request's role itself.
 *
 * Classes and Entrance sites (utils/sectionSites.ts, when set up): a class page (/classes…, a class test
 * start) opens on the Classes site and an entrance page (/tests/entrance…) on the Entrance site, from the
 * main site or from the other one, through /handoff/open when signed in so the sign-in goes along.
 * Shared pages (home, account, profile, dashboard…) stay where they are.
 * The API checks the same rule itself (backend App\Support\Section).
 */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname === "/super-admin" || pathname.startsWith("/super-admin/")) {
    const url = req.nextUrl.clone();
    // There is one sign-in page for everyone.
    url.pathname = pathname === "/super-admin/signin" ? "/signin" : `/dashboard${pathname.slice("/super-admin".length)}`;
    return NextResponse.redirect(url, 308);
  }

  if (SECTION_SITES) {
    const wanted = sectionForPath(pathname, search);
    if (wanted && wanted !== sectionForHost(req.headers.get("host"))) {
      // Signed in, or a click inside the app (a background fetch, which a browser does not let follow a
      // redirect to another address): /handoff/open on this site takes over and opens the other site.
      if (req.cookies.get(SIGNED_IN_COOKIE)?.value === "1" || req.headers.get("sec-fetch-dest") === "empty") {
        const url = req.nextUrl.clone();
        url.pathname = "/handoff/open";
        url.search = `?next=${encodeURIComponent(pathname + search)}`;
        return NextResponse.redirect(url, 307);
      }
      // Temporary (307): the sites can be switched off again without browsers remembering it.
      return NextResponse.redirect(new URL(pathname + search, sectionOrigin(wanted)), 307);
    }
  }

  const inDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  if (inDashboard && req.cookies.get("ss_area")?.value === "admin") {
    const url = req.nextUrl.clone();
    url.pathname = `/super-admin${pathname.slice("/dashboard".length)}`;
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/super-admin", "/super-admin/:path*", "/dashboard", "/dashboard/:path*", "/classes", "/classes/:path*", "/tests/:path*", "/test/start"],
};
