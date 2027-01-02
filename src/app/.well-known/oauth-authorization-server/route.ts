import { AGENT_SCOPES } from '@/lib/agent-tokens'
import { oauthIssuer } from '@/lib/oauth'
import { app } from '@/lib/routes'

export async function GET() {
    const issuer = oauthIssuer()

    return Response.json({
        issuer,
        authorization_endpoint: `${issuer}${app.oauth.authorize()}`,
        token_endpoint: `${issuer}${app.api.oauth.token()}`,
        revocation_endpoint: `${issuer}${app.api.oauth.revoke()}`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        revocation_endpoint_auth_methods_supported: ['none'],
        scopes_supported: AGENT_SCOPES,
        authorization_response_iss_parameter_supported: true,
    })
}
