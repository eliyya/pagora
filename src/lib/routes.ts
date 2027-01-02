// @type-routes-hash: d3fcf17ec94ab25e15a491f3be586a0978ee661383dc00af7fe5c6af57924ba4
// @type-routes-input-hash: c19de8b5547c58732c0d4dd660bb2e98881cb7346a21fb036cb7e66298a0cf6d
interface App {
        '.well-known': {
            'oauth-authorization-server': {
                (): `/.well-known/oauth-authorization-server`
            }
            'oauth-protected-resource': {
                (): `/.well-known/oauth-protected-resource`
            }
        }
        api: {
            'agent-tokens': {
                $token_id: {
                    <$token_id extends string>($token_id: $token_id): `/api/agent-tokens/${$token_id}`
                }
                (): `/api/agent-tokens`
            }
            auth: {
                login: {
                    (): `/api/auth/login`
                }
                logout: {
                    (): `/api/auth/logout`
                }
            }
            cards: {
                $card_id: {
                    sync: {
                        <$card_id extends string>($card_id: $card_id): `/api/cards/${$card_id}/sync`
                    }
                }
            }
            cron: {
                subscriptions: {
                    (): `/api/cron/subscriptions`
                }
            }
            mcp: {
                (): `/api/mcp`
                version: {
                    (): `/api/mcp/version`
                }
            }
            oauth: {
                authorize: {
                    (): `/api/oauth/authorize`
                }
                revoke: {
                    (): `/api/oauth/revoke`
                }
                token: {
                    (): `/api/oauth/token`
                }
            }
        }
        auth: {
            login: {
                (): `/auth/login`
            }
        }
        dashboard: {
            card: {
                $card_id: {
                    <$card_id extends string>($card_id: $card_id): `/dashboard/card/${$card_id}`
                }
                (): `/dashboard/card`
            }
            (): `/dashboard`
        }
        oauth: {
            authorize: {
                (): `/oauth/authorize`
            }
        }
        offline: {
            (): `/offline`
        }
        (): `/`
        serwist: {
            $path: {
                <$path extends string>($path: $path): `/serwist/${$path}`
            }
        }
    }


export const app = Object.assign(
        () => `/`,
        {
        '.well-known': {
            'oauth-authorization-server': () => `/.well-known/oauth-authorization-server`,
            'oauth-protected-resource': () => `/.well-known/oauth-protected-resource`
        },
        api: {
            'agent-tokens': Object.assign(
                () => `/api/agent-tokens`,
                {
                $token_id: ($token_id: string) => `/api/agent-tokens/${$token_id}`
                }
            ),
            auth: {
                login: () => `/api/auth/login`,
                logout: () => `/api/auth/logout`
            },
            cards: {
                $card_id: {
                    sync: ($card_id: string) => `/api/cards/${$card_id}/sync`
                }
            },
            cron: {
                subscriptions: () => `/api/cron/subscriptions`
            },
            mcp: Object.assign(
                () => `/api/mcp`,
                {
                version: () => `/api/mcp/version`
                }
            ),
            oauth: {
                authorize: () => `/api/oauth/authorize`,
                revoke: () => `/api/oauth/revoke`,
                token: () => `/api/oauth/token`
            }
        },
        auth: {
            login: () => `/auth/login`
        },
        dashboard: Object.assign(
            () => `/dashboard`,
            {
            card: Object.assign(
                () => `/dashboard/card`,
                {
                $card_id: ($card_id: string) => `/dashboard/card/${$card_id}`
                }
            )
            }
        ),
        oauth: {
            authorize: () => `/oauth/authorize`
        },
        offline: () => `/offline`,
        serwist: {
            $path: ($path: string) => `/serwist/${$path}`
        }
        }
    ) as App
