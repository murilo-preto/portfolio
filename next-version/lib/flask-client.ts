import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clientForwardingHeaders } from "@/lib/proxy-headers";

/**
 * Fetches from Flask with the caller's access token, returning Flask's own
 * response untouched, or null when there is no token to send. For routes that
 * need the body as something other than JSON (cover images); pass the result
 * through `withRefreshedToken` so a refreshed token still reaches the browser.
 */
export async function fetchFlaskRaw(
  url: string,
  options: RequestInit = {}
): Promise<Response | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;
  if (!token) return null;

  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      ...(await clientForwardingHeaders()),
      Authorization: `Bearer ${token}`,
    },
  });
}

/**
 * If Flask sent a refreshed access token in its Set-Cookie header, set it on
 * the response going back to the browser. Returns that response.
 */
export function withRefreshedToken(flaskRes: Response, response: NextResponse): NextResponse {
  const setCookie = flaskRes.headers.get("Set-Cookie");
  if (setCookie) {
    const match = setCookie.match(/access_token=([^;]+)/);
    if (match && match[1]) {
      response.cookies.set({
        name: "access_token",
        value: match[1],
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 48,
      });
    }
  }
  return response;
}

/**
 * Fetches from Flask with the current access token and handles token refresh.
 * If Flask refreshes the token, updates the browser cookie.
 */
export async function fetchWithTokenRefresh(
  url: string,
  options: RequestInit = {}
) {
  const flaskRes = await fetchFlaskRaw(url, options);
  if (!flaskRes) {
    return {
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      ok: false,
    };
  }

  // Create response
  let response: NextResponse;
  try {
    const data = await flaskRes.json();
    response = NextResponse.json(data, { status: flaskRes.status });
  } catch {
    response = NextResponse.json({}, { status: flaskRes.status });
  }

  return {
    response: withRefreshedToken(flaskRes, response),
    ok: flaskRes.ok,
  };
}
