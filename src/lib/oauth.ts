import { Prisma } from '@/db/generated/prisma/client'
import { db } from '@/db/prisma'
import { app } from '@/lib/routes'
import { epochMilliseconds } from '@/lib/dates'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Temporal } from 'temporal-polyfill'
import { generateAgentToken, hashAgentToken, type AgentScope } from './agent-tokens'
import { generateRefreshToken, weakHash } from './crypt'
import { codeChallenge } from './discord-pkce'
import { APP_URL } from './envs'

const ACCESS_TOKEN_SECONDS = 60 * 60
const CODE_SECONDS = 5 * 60
const REFRESH_TOKEN_SECONDS = 90 * 24 * 60 * 60

interface OAuthClient {
    id: string
    name: string
    redirectUris: readonly string[]
    scopes: readonly AgentScope[]
}

/** Public clients: they have no secret, so PKCE and the exact redirect protect them. */
const OAUTH_CLIENTS: readonly OAuthClient[] = [
    {
        id: 'cardwatcher',
        name: 'Cardwatcher',
        redirectUris: ['com.eli.cardwatcher:/oauth'],
        scopes: ['cards:read', 'charges:write'],
    },
]

export function getOAuthClient(id: unknown) {
    return OAUTH_CLIENTS.find((client) => client.id === id) ?? null
}

export function oauthIssuer() {
    return new URL(APP_URL).origin
}

function secondsFromNow(seconds: number) {
    return new Date(Temporal.Now.instant().add({ seconds }).epochMilliseconds)
}

function isExpired(date: Date) {
    return epochMilliseconds(date) <= Temporal.Now.instant().epochMilliseconds
}

export interface AuthorizationRequest {
    client: OAuthClient
    redirectUri: string
    scopes: AgentScope[]
    codeChallenge: string
    state: string | null
}

export type AuthorizationResult =
    | { type: 'valid'; request: AuthorizationRequest }
    /** The client or its redirect can't be trusted: tell the user, never redirect. */
    | { type: 'untrusted' }
    | { type: 'error'; redirectTo: string }

export function parseAuthorizationRequest(params: URLSearchParams): AuthorizationResult {
    const client = getOAuthClient(params.get('client_id'))
    const redirectUri = params.get('redirect_uri')
    if (!client || !redirectUri || !client.redirectUris.includes(redirectUri)) {
        return { type: 'untrusted' }
    }

    const state = params.get('state')
    const fail = (error: string): AuthorizationResult => ({
        type: 'error',
        redirectTo: authorizationRedirect({ redirectUri, state }, { error }),
    })

    const names = [...params.keys()]
    if (new Set(names).size !== names.length) return { type: 'untrusted' }
    if (params.get('response_type') !== 'code') return fail('unsupported_response_type')
    const challenge = params.get('code_challenge')
    if (
        params.get('code_challenge_method') !== 'S256' ||
        !challenge ||
        !/^[A-Za-z0-9_-]{43}$/.test(challenge)
    ) {
        return fail('invalid_request')
    }
    const resource = params.get('resource')
    if (resource !== null && resource !== `${oauthIssuer()}${app.api.mcp()}`) {
        return fail('invalid_target')
    }
    const requested = params.get('scope')?.split(' ').filter(Boolean) ?? []
    if (!requested.every((scope) => client.scopes.some((allowed) => allowed === scope))) {
        return fail('invalid_scope')
    }

    return {
        type: 'valid',
        request: {
            client,
            redirectUri,
            scopes: client.scopes.filter(
                (scope) => requested.length === 0 || requested.includes(scope),
            ),
            codeChallenge: challenge,
            state,
        },
    }
}

/** Built by hand because URL rewrites private-use schemes such as `com.example:/path`. */
export function authorizationRedirect(
    { redirectUri, state }: Pick<AuthorizationRequest, 'redirectUri' | 'state'>,
    result: { code: string } | { error: string },
) {
    const params = new URLSearchParams({ ...result })
    if (state !== null) params.set('state', state)
    params.set('iss', oauthIssuer())
    return `${redirectUri}?${params}`
}

export async function createAuthorizationCode(request: AuthorizationRequest, userId: string) {
    const code = randomBytes(32).toString('base64url')
    await db.oAuthCode.create({
        data: {
            code_hash: weakHash(code),
            client_id: request.client.id,
            user_id: userId,
            redirect_uri: request.redirectUri,
            code_challenge: request.codeChallenge,
            scopes: request.scopes,
            expires_at: secondsFromNow(CODE_SECONDS),
        },
    })
    return code
}

interface IssuedTokens {
    access_token: string
    token_type: 'Bearer'
    expires_in: number
    refresh_token: string
    scope: string
}

/** Null means `invalid_grant`. */
type GrantResult = Promise<IssuedTokens | null>

function revokeConnection(tx: Prisma.TransactionClient, id: string) {
    return tx.agentToken.updateMany({
        where: { id, revoked_at: null },
        data: { revoked_at: new Date(Temporal.Now.instant().epochMilliseconds) },
    })
}

async function createRefreshToken(tx: Prisma.TransactionClient, agentTokenId: string) {
    const refreshToken = generateRefreshToken()
    await tx.oAuthRefreshToken.create({
        data: {
            token_hash: weakHash(refreshToken),
            agent_token_id: agentTokenId,
            expires_at: secondsFromNow(REFRESH_TOKEN_SECONDS),
        },
    })
    return refreshToken
}

function tokenResponse(accessToken: string, refreshToken: string, scopes: string[]): IssuedTokens {
    return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_SECONDS,
        refresh_token: refreshToken,
        scope: scopes.join(' '),
    }
}

function verifierMatches(verifier: string, challenge: string) {
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false
    const actual = Buffer.from(codeChallenge(verifier))
    const expected = Buffer.from(challenge)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function exchangeAuthorizationCode(input: {
    client: OAuthClient
    code: string
    verifier: string
    redirectUri: string | null
}): GrantResult {
    const codeHash = weakHash(input.code)
    return db.$transaction(async (tx) => {
        // Two simultaneous exchanges must not both succeed.
        await tx.$queryRaw`SELECT 1 FROM oauth_codes WHERE code_hash = ${codeHash} FOR UPDATE`
        const code = await tx.oAuthCode.findUnique({ where: { code_hash: codeHash } })
        if (!code || code.client_id !== input.client.id) return null
        if (code.agent_token_id) {
            await revokeConnection(tx, code.agent_token_id)
            return null
        }
        if (
            isExpired(code.expires_at) ||
            (input.redirectUri !== null && input.redirectUri !== code.redirect_uri) ||
            !verifierMatches(input.verifier, code.code_challenge)
        ) {
            return null
        }

        const accessToken = generateAgentToken()
        const connection = await tx.agentToken.create({
            data: {
                user_id: code.user_id,
                name: input.client.name,
                token_hash: hashAgentToken(accessToken),
                scopes: code.scopes,
                expires_at: secondsFromNow(ACCESS_TOKEN_SECONDS),
                oauth_client_id: input.client.id,
            },
        })
        await tx.oAuthCode.update({
            where: { code_hash: codeHash },
            data: { agent_token_id: connection.id },
        })
        const refreshToken = await createRefreshToken(tx, connection.id)
        return tokenResponse(accessToken, refreshToken, connection.scopes)
    })
}

export function refreshConnection(client: OAuthClient, rawToken: string): GrantResult {
    const tokenHash = weakHash(rawToken)
    return db.$transaction(async (tx) => {
        const owner = await tx.oAuthRefreshToken.findUnique({
            where: { token_hash: tokenHash },
            select: { agent_token_id: true },
        })
        if (!owner) return null
        const id = owner.agent_token_id
        // Refreshes of one connection go one at a time.
        await tx.$queryRaw`SELECT 1 FROM agent_tokens WHERE id = ${id} FOR UPDATE`
        const token = await tx.oAuthRefreshToken.findUnique({
            where: { token_hash: tokenHash },
            include: { agentToken: true },
        })
        if (
            !token ||
            token.agentToken.revoked_at ||
            token.agentToken.oauth_client_id !== client.id ||
            isExpired(token.expires_at)
        ) {
            return null
        }

        if (token.rotated_at) {
            // A phone can lose the response and retry. That is safe until somebody
            // uses the tokens it did not receive; after that, treat it as stolen.
            const [retry] = await tx.$queryRaw<{ allowed: boolean }[]>`
                SELECT r.can_retry
                    AND (a.last_used_at IS NULL OR a.last_used_at <= r.rotated_at) AS allowed
                FROM oauth_refresh_tokens r
                JOIN agent_tokens a ON a.id = r.agent_token_id
                WHERE r.token_hash = ${tokenHash}
            `
            if (!retry?.allowed) {
                await revokeConnection(tx, id)
                return null
            }
        }

        // NOW() on both sides: last_used_at is also written by the database.
        await tx.$executeRaw`
            UPDATE oauth_refresh_tokens
            SET can_retry = (token_hash = ${tokenHash}),
                rotated_at = CASE
                    WHEN token_hash = ${tokenHash} THEN NOW()
                    ELSE COALESCE(rotated_at, NOW())
                END
            WHERE agent_token_id = ${id}
        `
        await tx.oAuthRefreshToken.deleteMany({
            where: {
                agent_token_id: id,
                expires_at: { lt: new Date(Temporal.Now.instant().epochMilliseconds) },
            },
        })
        const accessToken = generateAgentToken()
        await tx.agentToken.update({
            where: { id },
            data: {
                token_hash: hashAgentToken(accessToken),
                expires_at: secondsFromNow(ACCESS_TOKEN_SECONDS),
            },
        })
        const refreshToken = await createRefreshToken(tx, id)
        return tokenResponse(accessToken, refreshToken, token.agentToken.scopes)
    })
}

/** Accepts either token of the connection. Unknown tokens are ignored, as RFC 7009 asks. */
export async function revokeOAuthToken(client: OAuthClient, rawToken: string) {
    const hash = weakHash(rawToken)
    const connection = await db.agentToken.findFirst({
        where: {
            oauth_client_id: client.id,
            OR: [{ token_hash: hash }, { refreshTokens: { some: { token_hash: hash } } }],
        },
        select: { id: true },
    })
    if (connection) await revokeConnection(db, connection.id)
}

export function oauthJson(body: unknown, status = 200) {
    return Response.json(body, {
        status,
        headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' },
    })
}

/** Reads a form body, rejecting repeated parameters. */
export async function readOAuthForm(request: Request) {
    const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if (type !== 'application/x-www-form-urlencoded') return null
    const form = new URLSearchParams(await request.text())
    const names = [...form.keys()]
    return new Set(names).size === names.length ? form : null
}
