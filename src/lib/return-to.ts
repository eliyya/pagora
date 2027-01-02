import { app } from '@/lib/routes'
import { APP_URL } from './envs'

export const RETURN_TO_PARAM = 'return_to'

const MAX_RETURN_TO_LENGTH = 2000

/** Only the authorization page may follow the login, so this can't be an open redirect. */
export function readReturnTo(value: unknown) {
    if (typeof value !== 'string' || value.length > MAX_RETURN_TO_LENGTH) return null
    if (!URL.canParse(value, APP_URL)) return null
    const url = new URL(value, APP_URL)
    if (url.origin !== new URL(APP_URL).origin || url.pathname !== app.oauth.authorize()) return null
    return `${url.pathname}${url.search}`
}
