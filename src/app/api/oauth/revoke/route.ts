import { getOAuthClient, oauthJson, readOAuthForm, revokeOAuthToken } from '@/lib/oauth'

export async function POST(request: Request) {
    const form = await readOAuthForm(request)
    const token = form?.get('token')
    if (!form || !token) return oauthJson({ error: 'invalid_request' }, 400)
    const client = getOAuthClient(form.get('client_id'))
    if (!client) return oauthJson({ error: 'invalid_client' }, 401)

    await revokeOAuthToken(client, token)
    return oauthJson({})
}
