import { getCurrentUserAction } from '@/actions/users.action'
import { Button } from '@/components/ui/button'
import type { AgentScope } from '@/lib/agent-tokens'
import { parseAuthorizationRequest, type AuthorizationRequest } from '@/lib/oauth'
import { RETURN_TO_PARAM } from '@/lib/return-to'
import { app } from '@/lib/routes'
import { Check, ShieldAlert } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import { redirect } from 'next/navigation'

export const metadata: Metadata = {
    title: 'Conectar app',
    robots: { index: false },
}

const SCOPE_LABELS: Record<AgentScope, string> = {
    'cards:read': 'Ver tus tarjetas: nombre, banco, terminación, límite y fechas',
    'charges:read': 'Ver tus cargos y categorías',
    'charges:write': 'Crear cargos y categorías en tus tarjetas',
    'payments:write': 'Registrar pagos de tus cargos',
}

interface AuthorizePageProps {
    searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function AuthorizePage({ searchParams }: AuthorizePageProps) {
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(await searchParams)) {
        for (const item of [value ?? []].flat()) params.append(name, item)
    }

    const result = parseAuthorizationRequest(params)
    if (result.type === 'error') redirect(result.redirectTo)

    const user = await getCurrentUserAction()
    if (!user) {
        const returnTo = `${app.oauth.authorize()}?${params}`
        redirect(`${app.api.auth.login()}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo })}`)
    }

    return (
        <main className='flex min-h-screen items-center justify-center bg-linear-to-b from-background via-accent/10 to-secondary/10 px-4 py-10'>
            <section className='w-full max-w-md rounded-3xl border border-border/80 bg-card/95 p-6 shadow-xl shadow-primary/10 sm:p-8'>
                <div className='mb-6 flex items-center gap-3'>
                    <Image
                        src='/logo.png'
                        alt=''
                        width={48}
                        height={48}
                        className='size-12 rounded-2xl object-cover'
                    />
                    <p className='text-lg font-semibold'>Pagora</p>
                </div>
                {result.type === 'valid' ? (
                    <Consent request={result.request} username={user.username} params={params} />
                ) : (
                    <UntrustedRequest />
                )}
            </section>
        </main>
    )
}

function UntrustedRequest() {
    return (
        <div role='alert'>
            <ShieldAlert className='mb-3 size-8 text-destructive' />
            <h1 className='text-xl font-semibold tracking-tight'>No se puede conectar esta app</h1>
            <p className='mt-2 text-sm text-muted-foreground'>
                Pagora no reconoce la app o la solicitud está mal formada. No se compartió ningún
                dato. Vuelve a la app e intenta conectar de nuevo.
            </p>
        </div>
    )
}

interface ConsentProps {
    request: AuthorizationRequest
    username: string
    params: URLSearchParams
}

function Consent({ request, username, params }: ConsentProps) {
    return (
        <>
            <h1 className='text-xl font-semibold tracking-tight'>
                ¿Conectar {request.client.name} con tu cuenta?
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
                Sesión iniciada como <strong className='text-foreground'>{username}</strong>
            </p>

            <h2 className='mt-6 text-sm font-medium'>{request.client.name} podrá:</h2>
            <ul className='mt-2 space-y-2 text-sm'>
                {request.scopes.map((scope) => (
                    <li key={scope} className='flex gap-2'>
                        <Check className='mt-0.5 size-4 shrink-0 text-accent' />
                        {SCOPE_LABELS[scope]}
                    </li>
                ))}
            </ul>
            <p className='mt-4 text-sm text-muted-foreground'>
                Puedes quitarle el acceso cuando quieras desde Agents, en tu panel.
            </p>

            {/* A plain form, so the browser itself follows the redirect back to the app. */}
            <form
                method='post'
                action={app.api.oauth.authorize()}
                className='mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end'
            >
                {[...params].map(([name, value]) => (
                    <input key={name} type='hidden' name={name} value={value} />
                ))}
                <Button type='submit' name='decision' value='deny' variant='outline' className='h-11 px-4'>
                    Cancelar
                </Button>
                <Button type='submit' name='decision' value='allow' className='h-11 px-4'>
                    Conectar
                </Button>
            </form>
        </>
    )
}
