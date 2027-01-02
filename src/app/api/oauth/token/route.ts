import {
    exchangeAuthorizationCode,
    getOAuthClient,
    oauthJson,
    readOAuthForm,
    refreshConnection,
} from '@/lib/oauth'

export async function POST(request: Request) {
    const form = await readOAuthForm(request)
    if (!form) return oauthJson({ error: 'invalid_request' }, 400)
    const client = getOAuthClient(form.get('client_id'))
    if (!client) return oauthJson({ error: 'invalid_client' }, 401)

    const grantType = form.get('grant_type')
    let tokens
    if (grantType === 'authorization_code') {
        const code = form.get('code')
        const verifier = form.get('code_verifier')
        if (!code || !verifier) return oauthJson({ error: 'invalid_request' }, 400)
        tokens = await exchangeAuthorizationCode({
            client,
            code,
            verifier,
            redirectUri: form.get('redirect_uri'),
        })
    } else if (grantType === 'refresh_token') {
        const refreshToken = form.get('refresh_token')
        if (!refreshToken) return oauthJson({ error: 'invalid_request' }, 400)
        tokens = await refreshConnection(client, refreshToken)
    } else {
        return oauthJson({ error: 'unsupported_grant_type' }, 400)
    }

    return tokens ? oauthJson(tokens) : oauthJson({ error: 'invalid_grant' }, 400)
}
