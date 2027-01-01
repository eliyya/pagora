import { z } from 'zod'
import { CARD_BRAND } from '@/db/generated/prisma/enums'

const POSTGRES_INTEGER_MAX = 2_147_483_647

export const CreateCardSchema = z.object({
    name: z.string().min(1),
    bank: z.string().optional(),
    brand: z.enum(CARD_BRAND),
    last4: z.string().regex(/^\d{4}$/, 'deben ser 4 numeros'),
    closing_day: z.coerce.number().int().min(1).max(31),
    due_day: z.coerce.number().int().min(1).max(31),
    /// In pesos, as typed in the form. Stored in cents.
    credit_limit: z.coerce
        .number()
        .positive()
        .max(Math.floor(POSTGRES_INTEGER_MAX / 100)),
})

export const UpdateCardSchema = CreateCardSchema.extend({
    name: z.string().trim().min(1),
    bank: z.string().trim().optional(),
    /// In cents, like the database column.
    credit_limit: z.number().int().positive().max(POSTGRES_INTEGER_MAX),
})

export type CreateCard = z.infer<typeof CreateCardSchema>
export type UpdateCard = z.infer<typeof UpdateCardSchema>

export const DEFAULT_CREATE_CARD_VALUE: CreateCard = {
    brand: CARD_BRAND.mastercard,
    name: '',
    closing_day: 1,
    credit_limit: 1_000,
    due_day: 1,
    last4: '',
    bank: '',
}
