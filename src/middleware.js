import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { getAllowedEmbedOrigins, getAppMode } from './lib/config.js';

const NO_STORE_PREFIXES = [
  '/api',
  '/teacher',
  '/school',
  '/student',
  '/embed',
  '/passport',
  '/print',
];

function shouldSetNoStore(pathname) {
  return NO_STORE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isEmbedRoute(pathname) {
  return pathname === '/embed' || pathname.startsWith('/embed/');
}

function buildFrameAncestorsDirective(pathname) {
  if (!isEmbedRoute(pathname)) {
    return "frame-ancestors 'none'";
  }
  const origins = getAllowedEmbedOrigins();
  if (origins.length === 0) {
    return "frame-ancestors 'self'";
  }
  return `frame-ancestors 'self' ${origins.join(' ')}`;
}

function applySecurityHeaders(response, pathname) {
  const frameAncestors = buildFrameAncestorsDirective(pathname);
  response.headers.set('Content-Security-Policy', frameAncestors);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');

  if (!isEmbedRoute(pathname)) {
    response.headers.set('X-Frame-Options', 'DENY');
  } else {
    response.headers.delete('X-Frame-Options');
  }

  if (shouldSetNoStore(pathname)) {
    response.headers.set('Cache-Control', 'no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
  }

  return response;
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // Refresh Supabase SSR session cookies when running in real Supabase mode
  if (getAppMode() === 'supabase') {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) {
              request.cookies.set(name, value);
            }
            response = NextResponse.next({
              request: {
                headers: request.headers,
              },
            });
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
          },
        },
      }
    );

    try {
      await supabase.auth.getUser();
    } catch {
      // Allow downstream route handlers to enforce authentication cleanly.
    }
  }

  return applySecurityHeaders(response, pathname);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest\\.json|sw\\.js).*)',
  ],
};
