'use client'

import { updateCardAction } from '@/actions/card.action'
import { CurrencyInput } from '@/components/currency-input'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { CARD_BRAND } from '@/db/generated/prisma/enums'
import type { UpdateCard } from '@/schemas/card.schema'
import { useInfo, type CardItem } from '@/stores/info.store'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { toast } from 'sonner'

const BRANDS = [
    { label: 'Mastercard', value: CARD_BRAND.mastercard },
    { label: 'Visa', value: CARD_BRAND.visa },
    { label: 'American Express', value: CARD_BRAND.amex },
]

export function EditCardDialog({
    open,
    onOpenChange,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
}) {
    const card = useInfo((s) => s.card)

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-sm'>
                {card && (
                    <EditCardForm
                        key={card.id}
                        card={card}
                        onSaved={() => onOpenChange(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    )
}

function EditCardForm({
    card,
    onSaved,
}: {
    card: CardItem
    onSaved: () => void
}) {
    const refreshCards = useInfo((s) => s.refreshCards)
    const router = useRouter()
    const [fields, setFields] = useState<UpdateCard>({
        name: card.name,
        bank: card.bank ?? '',
        brand: card.brand,
        last4: card.last4,
        closing_day: card.closing_day,
        due_day: card.due_day,
        credit_limit: card.credit_limit,
    })
    const [fieldErrors, setFieldErrors] = useState<
        Partial<Record<keyof UpdateCard, string[]>>
    >({})
    const [error, setError] = useState<string | null>(null)
    const [pending, setPending] = useState(false)

    function update<K extends keyof UpdateCard>(key: K, value: UpdateCard[K]) {
        setFields((current) => ({ ...current, [key]: value }))
    }

    function errorsFor(key: keyof UpdateCard) {
        return fieldErrors[key]?.map((message) => (
            <FieldError key={message}>{message}</FieldError>
        ))
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setPending(true)
        setError(null)
        setFieldErrors({})
        try {
            const result = await updateCardAction(card.id, fields)
            if (result.fieldErrors) {
                setFieldErrors(result.fieldErrors)
                return
            }
            if (result.error) {
                setError(result.error)
                return
            }
        } catch {
            setError('Could not save the card. Check your connection.')
            return
        } finally {
            setPending(false)
        }

        toast.success('Card updated')
        onSaved()
        // The card is already saved; a failed refresh only delays showing it.
        await refreshCards().catch(() => undefined)
        router.refresh()
    }

    return (
        <form onSubmit={handleSubmit} className='flex flex-col gap-6'>
            <DialogHeader>
                <DialogTitle>Edit Card</DialogTitle>
                <DialogDescription>
                    Update the details of this card. Its charges are kept.
                </DialogDescription>
            </DialogHeader>
            <FieldGroup>
                <Field>
                    <Label htmlFor='edit-card-name'>Name</Label>
                    <Input
                        id='edit-card-name'
                        required
                        value={fields.name}
                        onChange={(event) => update('name', event.target.value)}
                    />
                    {errorsFor('name')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-bank'>Bank</Label>
                    <Input
                        id='edit-card-bank'
                        value={fields.bank}
                        onChange={(event) => update('bank', event.target.value)}
                    />
                    {errorsFor('bank')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-brand'>Brand</Label>
                    <Select
                        value={fields.brand}
                        onValueChange={(value) => {
                            if (value) update('brand', value)
                        }}
                        items={BRANDS}
                    >
                        <SelectTrigger id='edit-card-brand' className='w-full'>
                            <SelectValue placeholder='Brand' />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                {BRANDS.map((brand) => (
                                    <SelectItem
                                        key={brand.value}
                                        value={brand.value}
                                    >
                                        {brand.label}
                                    </SelectItem>
                                ))}
                            </SelectGroup>
                        </SelectContent>
                    </Select>
                    {errorsFor('brand')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-last4'>Last 4 Numbers</Label>
                    <Input
                        id='edit-card-last4'
                        inputMode='numeric'
                        pattern='[0-9]{4}'
                        maxLength={4}
                        title='4 digits'
                        required
                        value={fields.last4}
                        onChange={(event) =>
                            update('last4', event.target.value)
                        }
                    />
                    {errorsFor('last4')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-closing-day'>Closing Day</Label>
                    <Input
                        id='edit-card-closing-day'
                        type='number'
                        min={1}
                        max={31}
                        required
                        value={fields.closing_day || ''}
                        onChange={(event) =>
                            update('closing_day', Number(event.target.value))
                        }
                    />
                    {errorsFor('closing_day')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-due-day'>Due Day</Label>
                    <Input
                        id='edit-card-due-day'
                        type='number'
                        min={1}
                        max={31}
                        required
                        value={fields.due_day || ''}
                        onChange={(event) =>
                            update('due_day', Number(event.target.value))
                        }
                    />
                    {errorsFor('due_day')}
                </Field>
                <Field>
                    <Label htmlFor='edit-card-credit-limit'>Credit Limit</Label>
                    <CurrencyInput
                        id='edit-card-credit-limit'
                        required
                        valueCents={fields.credit_limit}
                        onValueCentsChange={(value) =>
                            update('credit_limit', value)
                        }
                    />
                    {errorsFor('credit_limit')}
                </Field>
                {error && <FieldError>{error}</FieldError>}
            </FieldGroup>
            <DialogFooter>
                <DialogClose
                    render={<Button variant='outline'>Cancel</Button>}
                />
                <Button type='submit' disabled={pending}>
                    Save changes
                </Button>
            </DialogFooter>
        </form>
    )
}
