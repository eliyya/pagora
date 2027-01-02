import { getCurrentUserAction } from '@/actions/users.action'
import {
    authorizationRedirect,
    createAuthorizationCode,
    oauthIssuer,
    oauthJson,
    parseAuthorizationRequest,
    readOAuthForm,
} from '@/lib/oauth'

/** Receives the answer from the consent page. */
export async function POST(request: Request) {
    // Another site must not be able to approve on behalf of the user.
    if (request.headers.get('origin') !== oauthIssuer()) {
        return oauthJson({ error: 'forbidden' }, 403)
    }
    const user = await getCurrentUserAction()
    if (!user) return oauthJson({ error: 'unauthorized' }, 401)
    const form = await readOAuthForm(request)
    if (!form) return oauthJson({ error: 'invalid_request' }, 400)

    const decision = form.get('decision')
    form.delete('decision')
    const result = parseAuthorizationRequest(form)
    if (result.type === 'untrusted') return oauthJson({ error: 'invalid_request' }, 400)

    let location
    if (result.type === 'error') {
        location = result.redirectTo
    } else if (decision === 'allow') {
        const code = await createAuthorizationCode(result.request, user.id)
        location = authorizationRedirect(result.request, { code })
    } else {
        location = authorizationRedirect(result.request, { error: 'access_denied' })
    }
    return new Response(null, {
        status: 303,
        headers: { Location: location, 'Cache-Control': 'no-store' },
    })
}
