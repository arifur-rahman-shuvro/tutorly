import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() validates the token with the auth server (unlike getSession()).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const role = (user?.app_metadata as { role?: string } | undefined)?.role;
  const path = request.nextUrl.pathname;
  const home = role === "teacher" ? "/teacher" : role === "student" ? "/student" : "/login";

  const redirect = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (path.startsWith("/teacher") || path.startsWith("/student")) {
    if (!user) return redirect("/login");
    if (path.startsWith("/teacher") && role !== "teacher") return redirect(home);
    if (path.startsWith("/student") && role !== "student") return redirect(home);
  }
  if (path === "/") return redirect(home);
  if (path === "/login" && user && !request.nextUrl.searchParams.has("err")) return redirect(home);

  return response;
}
