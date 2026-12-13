import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /login・/api/v1(独自のAPIキー認証)以外は、認証済み社員のみ
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return new NextResponse("Supabase の環境変数が未設定です", { status: 503 });
  }
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user && !request.nextUrl.pathname.startsWith("/login")) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }
  // 一時パスワードのままのユーザーは、パスワード変更が済むまで他のページを使えない
  const path = request.nextUrl.pathname;
  if (user?.user_metadata?.must_change_password === true && path !== "/account/password" && path !== "/auth/signout") {
    const url = request.nextUrl.clone();
    url.pathname = "/account/password";
    url.search = "";
    return NextResponse.redirect(url);
  }
  // 社外弁護士は、割り当てられた相談まわりのページ以外は使えない(DB側のRLSでも別途ブロック済み)
  if (user?.app_metadata?.role === "lawyer") {
    const allowed = ["/consultations", "/consultations-files", "/archive", "/files", "/account/password", "/auth/signout", "/login"];
    if (!allowed.some((p) => path === p || path.startsWith(p + "/"))) {
      const u = request.nextUrl.clone();
      u.pathname = "/consultations";
      u.search = "";
      return NextResponse.redirect(u);
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/v1|api/cron).*)"],
};
