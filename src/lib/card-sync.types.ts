export type DailySummary = {
    date: string
    payments: number
    charges: number
}

export type CardSyncAccess = 'read' | 'write' | 'owner'

export type SerializedChargeKind =
    | 'single'
    | 'installment_parent'
    | 'installment'

export type SerializedChargeCategory = {
    id: string
    card_id: string
    name: string
    monthly_budget: number
    created_at: string
    updated_at: string
}

export type SerializedCharge = {
    id: string
    name: string
    card_id: string
    category_id: string | null
    kind: SerializedChargeKind
    installment_parent_id: string | null
    installment_number: number | null
    installment_count: number | null
    subscription_id?: string | null
    subscription_due_on?: string | null
    scheduled_for: string
    amount: number
    paid: number
    revision: number
    created_at: string
    updated_at: string
    category: SerializedChargeCategory | null
}

/** Card settings as of `sync_version`, so open sessions pick up edits. */
export type SyncedCardDetails = {
    id: string
    name: string
    bank: string | null
    brand: 'mastercard' | 'visa' | 'amex'
    last4: string
    closing_day: number
    due_day: number
    credit_limit: number
    sync_version: number
}

export type CardSyncPayload = {
    /** Missing in responses from servers older than this field. */
    card?: SyncedCardDetails
    mode: 'snapshot' | 'delta'
    access: CardSyncAccess
    cursor: number
    charges: SerializedCharge[]
    deletedChargeIds: string[]
    categories: SerializedChargeCategory[]
    deletedCategoryIds: string[]
    summary: DailySummary[] | null
}
