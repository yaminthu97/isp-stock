import { NextResponse } from 'next/server'
import { auth } from '@/auth'

// Optimistic check only: redirects based on the JWT cookie, no DB access.
// Real authorization happens in the Data Access Layer (lib/dal.ts), called
// from every Server Component / Server Action that touches protected data.
const publicRoutes = ['/login']

export const proxy = auth((req) => {
  const isLoggedIn = !!req.auth
  const isPublicRoute = publicRoutes.includes(req.nextUrl.pathname)

  if (!isLoggedIn && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', req.nextUrl))
  }

  if (isLoggedIn && isPublicRoute) {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
  }
})

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.(?:png|svg|ico)$).*)'],
}
