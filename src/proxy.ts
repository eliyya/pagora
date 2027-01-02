import { epochMilliseconds } from '@/lib/dates'
import { verifySessionJWT } from '@/lib/session-jwt'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { APP_URL, NODE_ENV } from './lib/envs'
import { COOKIES, REDIRECT_PATH } from './lib/constants'
import { db } from './db/prisma'
import { createJWT, generateRefreshToken, weakHash } from './lib/crypt'
import { Temporal } from 'temporal-polyfill'
import { app } from '@/lib/routes'
import { RETURN_TO_PARAM, readReturnTo } from '@/lib/return-to'

export async function proxy(request: NextRequest) {
    // Let the OAuth handler validate callbacks, including malformed ones.
    if (request.nextUrl.pathname === app.api.auth.login() &&
        ['code', 'state', 'error'].some((key) => request.nextUrl.searchParams.has(key))) {
        return NextResponse.next()
    }
    const cookie = request.cookies.get(COOKIES.SESSION)?.value
    const refresh = request.cookies.get(COOKIES.REFRESH)?.value

    if (!cookie) {
        if (!refresh) {
            return authenticationFailure(request)
        }
        return await refreshToken(request, refresh)
    }
    const jwtPayload = await verifySessionJWT(cookie).catch(
        () => null,
    )

    if (!jwtPayload) {
        if (!refresh) {
            return authenticationFailure(request)
        }
        return await refreshToken(request, refresh)
    }
    return authenticatedResponse(request)
}

export const config = {
    matcher: ['/dashboard/:path*', '/api/cards/:cardId/sync', '/auth/login', '/api/auth/login', '/oauth/authorize'],
}

function isLoginRequest(request: NextRequest) {
    return request.nextUrl.pathname === app.auth.login() ||
        request.nextUrl.pathname === app.api.auth.login()
}

function authenticatedResponse(request: NextRequest) {
    if (isLoginRequest(request)) {
        const returnTo = readReturnTo(request.nextUrl.searchParams.get(RETURN_TO_PARAM))
        const response = NextResponse.redirect(new URL(returnTo ?? app.dashboard(), APP_URL))
        response.headers.set('Cache-Control', 'no-store')
        return response
    }
    return NextResponse.next({ request: { headers: request.headers } })
}

function authenticationFailure(request: NextRequest) {
    if (isLoginRequest(request)) return NextResponse.next()
    if (request.nextUrl.pathname.startsWith('/api/cards/')) {
        return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
    const login = new URL(REDIRECT_PATH, APP_URL)
    const returnTo = readReturnTo(request.nextUrl.pathname + request.nextUrl.search)
    if (returnTo) login.searchParams.set(RETURN_TO_PARAM, returnTo)
    return NextResponse.redirect(login)
}

async function refreshToken(request: NextRequest, refresh: string) {
    const currentRefreshHash = weakHash(refresh)
    const session = await db.session.findUnique({
        where: {
            refresh_token: currentRefreshHash,
        },
    })
    if (!session) {
        return authenticationFailure(request)
    }
    if (epochMilliseconds(session.expires_at) < Temporal.Now.instant().epochMilliseconds) {
        await db.session.deleteMany({
            where: { id: session.id },
        })
        return authenticationFailure(request)
    }
    const expires_at = new Date(
        Temporal.Now.instant().add({
            hours: 24 * 7,
        }).epochMilliseconds,
    )
    const refresh_token = generateRefreshToken()
    const rotated = await db.session.updateMany({
        where: {
            id: session.id,
            refresh_token: currentRefreshHash,
        },
        data: {
            refresh_token: weakHash(refresh_token),
            expires_at,
        },
    })
    if (rotated.count !== 1) return authenticationFailure(request)
    const jwt = await createJWT({
        sub: session.user_id,
        session_id: session.id,
    })
    request.cookies.set(COOKIES.SESSION, jwt)
    request.cookies.set(COOKIES.REFRESH, refresh_token)
    const response = authenticatedResponse(request)
    response.cookies.set(COOKIES.SESSION, jwt, {
        httpOnly: true,
        secure: NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60,
    })
    response.cookies.set(COOKIES.REFRESH, refresh_token, {
        httpOnly: true,
        secure: NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
    })
    return response
}
