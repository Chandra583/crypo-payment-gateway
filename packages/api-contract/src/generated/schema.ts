// GENERATED FROM openapi.yaml — DO NOT EDIT.
// Regenerate: pnpm --filter @gateway/api-contract run generate
// The spec is the source of truth (DESIGN II.2.1); this file is its typed mirror.
export interface paths {
    "/v1/payments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List payments
         * @description Cursor pagination, newest first. Unknown query parameters are a
         *     `validation` error, never ignored. Exact-match filters on up to four
         *     app-declared indexed metadata keys (`metadata.<key>=`) are accepted as
         *     well; they are declared on the `app` object and cannot be enumerated here.
         */
        get: operations["listPayments"];
        put?: never;
        /**
         * Create a payment
         * @description Prices in fiat and quotes crypto. With `asset` + `chain` the server binds a
         *     deposit address and locks a quote immediately (response is already
         *     `pending`); without them the payer picks at checkout (response is
         *     `created` with `deposit_address: null`, `quote: null`).
         *     `Idempotency-Key` is required (money-mutating create).
         */
        post: operations["createPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payments/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        /** Retrieve a payment */
        get: operations["getPayment"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payments/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Cancel a payment
         * @description Allowed in `created` or `pending` only (nothing detected). Sets `expired`
         *     with `expiry_reason: "canceled"` and emits `payment.expired`. Any other
         *     state is a `state_conflict`.
         */
        post: operations["cancelPayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payments/{id}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Resolve an underpaid branch
         * @description `accept_partial` proceeds to sweep what arrived (`underpaid_accepted: true`);
         *     `write_off` ends the payment as `failed` with
         *     `failure_reason: "underpaid_written_off"`. Resolving a non-branch state is
         *     a `state_conflict`.
         */
        post: operations["resolvePayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payment_links": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List payment links */
        get: operations["listPaymentLinks"];
        put?: never;
        /** Create a payment link */
        post: operations["createPaymentLink"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payment_links/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentLinkId"];
            };
            cookie?: never;
        };
        /** Retrieve a payment link */
        get: operations["getPaymentLink"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payment_links/{id}/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentLinkId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Deactivate a payment link
         * @description Stops new payments; in-flight payments finish normally.
         */
        post: operations["deactivatePaymentLink"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/invoices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List invoices */
        get: operations["listInvoices"];
        put?: never;
        /** Create an invoice (draft) */
        post: operations["createInvoice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/invoices/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        /** Retrieve an invoice */
        get: operations["getInvoice"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/invoices/{id}/finalize": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Finalize a draft invoice
         * @description Freezes amounts and mints the payer URL. Only a `draft` can be finalized.
         */
        post: operations["finalizeInvoice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/invoices/{id}/send": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Email an open invoice */
        post: operations["sendInvoice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/invoices/{id}/void": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Void an invoice */
        post: operations["voidInvoice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payouts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List payouts (Phase 2) */
        get: operations["listPayouts"];
        put?: never;
        /**
         * Create a payout (Phase 2)
         * @description Returns `feature_not_available` (403) until payouts are enabled for the merchant.
         */
        post: operations["createPayout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payouts/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PayoutId"];
            };
            cookie?: never;
        };
        /** Retrieve a payout (Phase 2) */
        get: operations["getPayout"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payout_batches": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create a payout batch (Phase 2)
         * @description Items are idempotent on `client_reference`; a malformed row rejects the whole batch with a `validation` problem listing row indexes.
         */
        post: operations["createPayoutBatch"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payout_batches/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PayoutBatchId"];
            };
            cookie?: never;
        };
        /** Retrieve a payout batch (Phase 2) */
        get: operations["getPayoutBatch"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/payout_batches/{id}/items": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PayoutBatchId"];
            };
            cookie?: never;
        };
        /** List the payouts of a batch (Phase 2) */
        get: operations["listPayoutBatchItems"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/apps/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Retrieve the authenticating app */
        get: operations["getCurrentApp"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update the authenticating app */
        patch: operations["updateCurrentApp"];
        trace?: never;
    };
    "/v1/apps/{app_id}/api_keys": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                app_id: components["schemas"]["AppId"];
            };
            cookie?: never;
        };
        /** List API keys */
        get: operations["listApiKeys"];
        put?: never;
        /**
         * Create an API key
         * @description The `secret` is present in this response only. Scopes are immutable afterwards (rotate to change).
         */
        post: operations["createApiKey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/apps/{app_id}/api_keys/{key_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                app_id: components["schemas"]["AppId"];
                key_id: components["schemas"]["ApiKeyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Revoke an API key immediately */
        delete: operations["deleteApiKey"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/apps/{app_id}/api_keys/{key_id}/rotate": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                app_id: components["schemas"]["AppId"];
                key_id: components["schemas"]["ApiKeyId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Rotate an API key
         * @description Creates a successor (new id + secret, same scopes and allowlist) and sets the old key's `expires_at` to now + 24 h. Both keys authenticate during the grace window.
         */
        post: operations["rotateApiKey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/webhook_endpoints": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List webhook endpoints */
        get: operations["listWebhookEndpoints"];
        put?: never;
        /**
         * Create a webhook endpoint
         * @description Management rides the scope of the events subscribed (`payment.*` needs `write:payments`, `payout.*`/`batch.completed` need `write:payouts`; `admin` covers any). The `secret` is present in this response only.
         */
        post: operations["createWebhookEndpoint"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/webhook_endpoints/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        /** Retrieve a webhook endpoint */
        get: operations["getWebhookEndpoint"];
        put?: never;
        post?: never;
        /** Remove a webhook endpoint */
        delete: operations["deleteWebhookEndpoint"];
        options?: never;
        head?: never;
        /** Update a webhook endpoint */
        patch: operations["updateWebhookEndpoint"];
        trace?: never;
    };
    "/v1/webhook_endpoints/{id}/rotate_secret": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Rotate the signing secret
         * @description Mints a new `whsec_…` (returned once); the old secret stays valid for 24 h, during which deliveries carry both signatures.
         */
        post: operations["rotateWebhookSecret"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/webhook_endpoints/{id}/test": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Fire a synthetic event at the endpoint
         * @description Sends a signed event of the requested type with a fixture object and an `evt_test_…` id that is never stored.
         */
        post: operations["testWebhookEndpoint"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List events
         * @description The reconciliation backstop — page forward by ULID cursor to converge without trusting delivery. Retention 13 months.
         */
        get: operations["listEvents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/events/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["EventId"];
            };
            cookie?: never;
        };
        /** Retrieve an event */
        get: operations["getEvent"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/rates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Non-binding rate preview */
        get: operations["listRates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/balances": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Fee ledger and usage view */
        get: operations["getBalance"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/balances/ledger_entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List fee-ledger entries */
        get: operations["listLedgerEntries"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/test/payments/{id}/simulate": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Drive a sandbox payment through the state machine
         * @description Test mode only (P-11). Emits the real webhooks. Illegal transitions are a `state_conflict`; live keys get `not_found`.
         */
        post: operations["simulatePayment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/test/debug/signature": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Show the canonical string and expected signature for a request
         * @description Test mode only (P-10). Computed with the calling test key's secret so integrators can diff their canonicalization against the server's.
         */
        post: operations["debugSignature"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @description Canonical 26-character Crockford base32 ULID, upper case. */
        Ulid: string;
        PaymentId: string;
        PaymentLinkId: string;
        InvoiceId: string;
        PayoutId: string;
        PayoutBatchId: string;
        AppId: string;
        /** @description The public key identifier (prefix + ULID). Safe to log. */
        ApiKeyId: string;
        WebhookEndpointId: string;
        EventId: string;
        DepositAddressId: string;
        ChainTxId: string;
        LedgerEntryId: string;
        SubscriptionId: string;
        IdempotencyKey: string;
        /**
         * Format: date-time
         * @description RFC 3339, UTC.
         */
        Timestamp: string;
        /** @description ISO-4217 code. */
        Currency: string;
        /** @description Integer minor units (e.g. cents). */
        FiatAmount: number;
        /** @description Integer base units as a decimal string (may exceed 2^53). */
        CryptoAmount: string;
        /** @description Presentation-only decimal rendering of a base-unit amount. */
        DisplayAmount: string;
        /**
         * @description Public chain slug. Closed set; test keys resolve each to its testnet without changing the slug.
         * @enum {string}
         */
        Chain: "ethereum" | "bsc" | "polygon" | "arbitrum" | "optimism" | "base" | "tron";
        /**
         * @description Closed set; valid (asset, chain) pairs are served by `GET /v1/rates`.
         * @enum {string}
         */
        Asset: "ETH" | "BNB" | "POL" | "TRX" | "USDT" | "USDC";
        /** @description Merchant key→value, ≤50 keys, ≤500 chars per value. Never shown to payers. */
        Metadata: {
            [key: string]: string;
        };
        /** @enum {string} */
        Scope: "read" | "write:payments" | "write:payouts" | "admin";
        /**
         * @description The closed webhook event catalog (charter §2.9).
         * @enum {string}
         */
        EventType: "payment.created" | "payment.detected" | "payment.confirmed" | "payment.completed" | "payment.underpaid" | "payment.overpaid" | "payment.expired" | "payment.failed" | "payout.created" | "payout.sent" | "payout.confirmed" | "payout.failed" | "batch.completed";
        ProblemFieldError: {
            field: string;
            message: string;
        };
        /** @description RFC 9457 problem document. `type` is `https://docs.<domain>/errors/<slug>`. */
        Problem: {
            /** Format: uri */
            type: string;
            title: string;
            status: number;
            detail?: string;
            /** @description The request path. */
            instance?: string;
            request_id: components["schemas"]["Ulid"];
            /** @description Field-level detail for `validation`. */
            errors?: components["schemas"]["ProblemFieldError"][];
            required_scope?: components["schemas"]["Scope"];
            /** @description On state_conflict: the resource's current status — a payment, invoice or payment link status, depending on the resource. */
            current_status?: string;
        } & {
            [key: string]: unknown;
        };
        /**
         * @description CLOSED enum pinned to charter §2.7; will not grow within v1.
         * @enum {string}
         */
        PaymentStatus: "created" | "pending" | "detected" | "confirming" | "confirmed" | "energy_provisioning" | "sweeping" | "settled" | "underpaid" | "overpaid" | "expired" | "failed";
        /**
         * @description Frozen numeric codes (8–9 reserved).
         * @enum {integer}
         */
        PaymentStatusCode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12 | 13;
        /** @enum {string} */
        ExpiryReason: "window_elapsed" | "canceled";
        /** @description The binding quote. `rate` is display-grade; the two integer amounts bind. */
        Quote: {
            fiat_amount: components["schemas"]["FiatAmount"];
            crypto_amount: components["schemas"]["CryptoAmount"];
            crypto_amount_display: components["schemas"]["DisplayAmount"];
            asset_decimals: number;
            /** @description Fiat units per one whole crypto unit, decimal string. */
            rate: string;
            quote_expires_at: components["schemas"]["Timestamp"];
        };
        Confirmations: {
            count: number;
            required: number;
        };
        ChainTx: {
            id: components["schemas"]["ChainTxId"];
            /** @enum {string} */
            type: "deposit" | "sweep";
            chain: components["schemas"]["Chain"];
            /** @description Transaction hash as the chain renders it (`0x…` on EVM, bare hex on TRON). */
            hash: string;
            amount: components["schemas"]["CryptoAmount"];
            detected_at: components["schemas"]["Timestamp"];
            confirmed_at: components["schemas"]["Timestamp"] | null;
        };
        Underpayment: {
            amount_remaining: components["schemas"]["CryptoAmount"];
            amount_remaining_display: components["schemas"]["DisplayAmount"];
            tolerance_bps: number;
            top_up_quote_expires_at: components["schemas"]["Timestamp"];
        };
        Overpayment: {
            amount_surplus: components["schemas"]["CryptoAmount"];
            amount_surplus_display: components["schemas"]["DisplayAmount"];
            /** @description Optionally captured from the payer at checkout. Refunds are out of band; nothing here promises one. */
            refund_address: string | null;
        };
        Payment: {
            id: components["schemas"]["PaymentId"];
            /** @constant */
            object: "payment";
            livemode: boolean;
            app_id: components["schemas"]["AppId"];
            status: components["schemas"]["PaymentStatus"];
            status_code: components["schemas"]["PaymentStatusCode"];
            /** @description Human label for `status` (GD-61 draft until ratified). */
            status_label: string;
            amount: components["schemas"]["FiatAmount"];
            currency: components["schemas"]["Currency"];
            asset: components["schemas"]["Asset"] | null;
            chain: components["schemas"]["Chain"] | null;
            quote: components["schemas"]["Quote"] | null;
            /** @description Null until a rail is chosen. */
            deposit_address: string | null;
            address_id: components["schemas"]["DepositAddressId"] | null;
            amount_paid: components["schemas"]["CryptoAmount"];
            amount_paid_display: components["schemas"]["DisplayAmount"];
            confirmations: components["schemas"]["Confirmations"];
            txs: components["schemas"]["ChainTx"][];
            underpayment: components["schemas"]["Underpayment"] | null;
            overpayment: components["schemas"]["Overpayment"] | null;
            /** @description Present after `accept_partial`. */
            underpaid_accepted?: boolean;
            expiry_reason?: components["schemas"]["ExpiryReason"];
            /** @description Present when `status` is `failed`, e.g. `underpaid_written_off`. */
            failure_reason?: string;
            link_id?: components["schemas"]["PaymentLinkId"];
            invoice_id?: components["schemas"]["InvoiceId"];
            description: string | null;
            metadata: components["schemas"]["Metadata"] | null;
            /** Format: uri */
            checkout_url: string;
            /** Format: uri */
            success_url: string | null;
            /** Format: uri */
            cancel_url: string | null;
            expires_at: components["schemas"]["Timestamp"];
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        PaymentCreateRequest: {
            amount: components["schemas"]["FiatAmount"];
            currency: components["schemas"]["Currency"];
            asset?: components["schemas"]["Asset"];
            chain?: components["schemas"]["Chain"];
            description?: string;
            metadata?: components["schemas"]["Metadata"];
            /** Format: uri */
            success_url?: string;
            /** Format: uri */
            cancel_url?: string;
            /**
             * @description Seconds. Default 3600.
             * @default 3600
             */
            expires_in?: number;
            /** Format: email */
            payer_email?: string;
        };
        PaymentResolveRequest: {
            /** @enum {string} */
            action: "accept_partial" | "write_off";
        };
        PaymentList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["Payment"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        PaymentLink: {
            id: components["schemas"]["PaymentLinkId"];
            /** @constant */
            object: "payment_link";
            livemode: boolean;
            /** Format: uri */
            url: string;
            active: boolean;
            /** @enum {string} */
            amount_type: "fixed" | "open";
            amount: components["schemas"]["FiatAmount"] | null;
            currency: components["schemas"]["Currency"];
            min_amount: components["schemas"]["FiatAmount"] | null;
            max_amount: components["schemas"]["FiatAmount"] | null;
            description: string | null;
            /** @constant */
            reusable: true;
            max_uses: number | null;
            uses: number;
            expires_at: components["schemas"]["Timestamp"] | null;
            metadata: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        PaymentLinkCreateRequest: {
            /** @enum {string} */
            amount_type: "fixed" | "open";
            amount?: components["schemas"]["FiatAmount"];
            currency: components["schemas"]["Currency"];
            min_amount?: components["schemas"]["FiatAmount"];
            max_amount?: components["schemas"]["FiatAmount"];
            description?: string;
            max_uses?: number;
            expires_at?: components["schemas"]["Timestamp"];
            metadata?: components["schemas"]["Metadata"];
        };
        PaymentLinkList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["PaymentLink"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        /**
         * @description Documentary statuses; `paid` flips only on the payment's `settled`.
         * @enum {string}
         */
        InvoiceStatus: "draft" | "open" | "paid" | "void" | "past_due";
        LineItem: {
            description: string;
            quantity: number;
            unit_amount: components["schemas"]["FiatAmount"];
            amount: components["schemas"]["FiatAmount"];
        };
        LineItemInput: {
            description: string;
            quantity: number;
            unit_amount: components["schemas"]["FiatAmount"];
        };
        InvoiceEmail: {
            deliver: boolean;
            /** Format: email */
            to: string | null;
            cc: string[];
        };
        InvoiceReminders: {
            enabled: boolean;
            /** @description Offsets relative to `due_date`, e.g. `-3d`, `0d`, `+3d`. */
            schedule: string[];
        };
        Invoice: {
            id: components["schemas"]["InvoiceId"];
            /** @constant */
            object: "invoice";
            livemode: boolean;
            /** @description `INV-{YYYY}-{6-digit per-merchant sequence}` once finalized (format pinned per P-09). */
            number: string | null;
            status: components["schemas"]["InvoiceStatus"];
            line_items: components["schemas"]["LineItem"][];
            amount_total: components["schemas"]["FiatAmount"];
            currency: components["schemas"]["Currency"];
            /** Format: date */
            due_date: string;
            /**
             * Format: uri
             * @description Minted at finalize.
             */
            url: string | null;
            payment_id: components["schemas"]["PaymentId"] | null;
            email: components["schemas"]["InvoiceEmail"];
            reminders: components["schemas"]["InvoiceReminders"];
            memo: string | null;
            metadata: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        InvoiceCreateRequest: {
            line_items: components["schemas"]["LineItemInput"][];
            currency: components["schemas"]["Currency"];
            /** Format: date */
            due_date: string;
            email?: {
                deliver?: boolean;
                /** Format: email */
                to?: string;
                cc?: string[];
            };
            reminders?: components["schemas"]["InvoiceReminders"];
            memo?: string;
            metadata?: components["schemas"]["Metadata"];
        };
        InvoiceList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["Invoice"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        /** @enum {string} */
        PayoutStatus: "created" | "approved" | "queued" | "signed" | "broadcast" | "confirming" | "confirmed" | "failed";
        /** @enum {integer} */
        PayoutStatusCode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 9;
        Payout: {
            id: components["schemas"]["PayoutId"];
            /** @constant */
            object: "payout";
            livemode: boolean;
            status: components["schemas"]["PayoutStatus"];
            status_code: components["schemas"]["PayoutStatusCode"];
            status_label: string;
            asset: components["schemas"]["Asset"];
            chain: components["schemas"]["Chain"];
            amount: components["schemas"]["CryptoAmount"];
            destination: string;
            description: string | null;
            client_reference: string | null;
            fee: {
                network_fee_estimate: components["schemas"]["CryptoAmount"];
            };
            tx: components["schemas"]["ChainTx"] | null;
            batch_id?: components["schemas"]["PayoutBatchId"];
            metadata?: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        PayoutCreateRequest: {
            asset: components["schemas"]["Asset"];
            chain: components["schemas"]["Chain"];
            amount: components["schemas"]["CryptoAmount"];
            destination: string;
            description?: string;
            client_reference?: string;
            metadata?: components["schemas"]["Metadata"];
        };
        PayoutList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["Payout"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        PayoutBatch: {
            id: components["schemas"]["PayoutBatchId"];
            /** @constant */
            object: "payout_batch";
            livemode: boolean;
            /** @enum {string} */
            status: "processing" | "completed";
            counts: {
                total: number;
                confirmed: number;
                failed: number;
            };
            metadata?: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        PayoutBatchCreateRequest: {
            items: {
                asset: components["schemas"]["Asset"];
                chain: components["schemas"]["Chain"];
                amount: components["schemas"]["CryptoAmount"];
                destination: string;
                client_reference: string;
            }[];
            metadata?: components["schemas"]["Metadata"];
        };
        App: {
            id: components["schemas"]["AppId"];
            /** @constant */
            object: "app";
            livemode: boolean;
            name: string;
            /** Format: uri */
            url: string | null;
            /** @description Default 50 bps (CR-16). */
            underpay_tolerance_bps: number;
            /** @description Effective bound is max(100 bps, dust floor) (CR-16). */
            overpay_tolerance_bps: number;
            /**
             * @description Applied 24 h after `expires_at` to unresolved underpayments.
             * @enum {string}
             */
            underpaid_auto_resolve: "accept_partial" | "write_off";
            indexed_metadata_keys: string[] | null;
            metadata: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        AppUpdateRequest: {
            name?: string;
            /** Format: uri */
            url?: string;
        };
        ApiKey: {
            id: components["schemas"]["ApiKeyId"];
            /** @constant */
            object: "api_key";
            app_id: components["schemas"]["AppId"];
            livemode: boolean;
            scopes: components["schemas"]["Scope"][];
            ip_allowlist: string[] | null;
            last_used_at: components["schemas"]["Timestamp"] | null;
            last_used_ip: string | null;
            /** @description Set to now + 24 h on the predecessor by `/rotate`. */
            expires_at: components["schemas"]["Timestamp"] | null;
            metadata: components["schemas"]["Metadata"] | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        ApiKeyWithSecret: components["schemas"]["ApiKey"] & {
            /** @description `sk_live_`/`sk_test_` + 43 base64url chars. Present in create/rotate responses only; never readable afterwards. */
            secret: string;
        };
        ApiKeyCreateRequest: {
            scopes: components["schemas"]["Scope"][];
            ip_allowlist?: string[];
            metadata?: components["schemas"]["Metadata"];
        };
        ApiKeyList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["ApiKey"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        /** @description An explicit event type or a wildcard family (`payment.*`, `payout.*`). */
        WebhookEventSelector: string;
        WebhookEndpoint: {
            id: components["schemas"]["WebhookEndpointId"];
            /** @constant */
            object: "webhook_endpoint";
            livemode: boolean;
            /** Format: uri */
            url: string;
            events: components["schemas"]["WebhookEventSelector"][];
            disabled: boolean;
            /** @description First characters of the secret, e.g. `whsec_YsTM…`. */
            secret_hint: string;
            last_delivery: {
                at: components["schemas"]["Timestamp"];
                status: number;
            } | null;
            description: string | null;
            created_at: components["schemas"]["Timestamp"];
            updated_at: components["schemas"]["Timestamp"];
        };
        WebhookEndpointWithSecret: components["schemas"]["WebhookEndpoint"] & {
            /** @description Full `whsec_…` value, present in create/rotate responses only. */
            secret: string;
        };
        WebhookEndpointCreateRequest: {
            /** Format: uri */
            url: string;
            /** @description Defaults to every type the key's scopes may subscribe to. */
            events?: components["schemas"]["WebhookEventSelector"][];
            description?: string;
        };
        WebhookEndpointUpdateRequest: {
            /** Format: uri */
            url?: string;
            events?: components["schemas"]["WebhookEventSelector"][];
            disabled?: boolean;
            description?: string;
        };
        WebhookTestRequest: {
            type: components["schemas"]["EventType"];
        };
        WebhookTestResult: {
            /** @constant */
            object: "webhook_test";
            event_id: string;
            delivered: boolean;
            response_status: number | null;
            latency_ms: number | null;
            error?: string;
        };
        WebhookEndpointList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["WebhookEndpoint"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        /** @description The frozen delivery envelope. `livemode` rides on the object. */
        Event: {
            id: components["schemas"]["EventId"];
            type: components["schemas"]["EventType"];
            created_at: components["schemas"]["Timestamp"];
            api_version: string;
            data: {
                object: components["schemas"]["Payment"] | components["schemas"]["Payout"] | components["schemas"]["PayoutBatch"];
            };
        };
        EventList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["Event"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        Rate: {
            asset: components["schemas"]["Asset"];
            chain: components["schemas"]["Chain"];
            /** @description Non-binding, fiat units per one whole crypto unit. */
            rate: string;
            as_of: components["schemas"]["Timestamp"];
        };
        RateList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["Rate"][];
        };
        Balance: {
            /** @constant */
            object: "balance";
            livemode: boolean;
            fee_ledger: {
                currency: components["schemas"]["Currency"];
                unbilled_fees: components["schemas"]["FiatAmount"];
                credits: components["schemas"]["FiatAmount"];
            };
            usage_today: {
                /** Format: date */
                date: string;
                settled_payments: number;
                plan_included: number;
                value_ceiling: components["schemas"]["FiatAmount"];
                subscription_id: components["schemas"]["SubscriptionId"];
            };
            as_of: components["schemas"]["Timestamp"];
        };
        LedgerEntry: {
            id: components["schemas"]["LedgerEntryId"];
            /** @enum {string} */
            type: "overage_fee" | "gas_rebill" | "value_cap_fee" | "invoice_settlement" | "credit_grant";
            /** @description Signed minor units. */
            amount: number;
            currency: components["schemas"]["Currency"];
            payment_id: components["schemas"]["PaymentId"] | null;
            description: string;
            created_at: components["schemas"]["Timestamp"];
        };
        LedgerEntryList: {
            /** @constant */
            object: "list";
            data: components["schemas"]["LedgerEntry"][];
            has_more: boolean;
            next_cursor: string | null;
        };
        SimulateRequest: {
            /** @enum {string} */
            scenario: "detected" | "confirm" | "underpay" | "overpay" | "expire";
            amount?: components["schemas"]["CryptoAmount"];
        };
        SimulateResponse: {
            payment: components["schemas"]["Payment"];
            applied: {
                from_status: components["schemas"]["PaymentStatus"];
                to_status: components["schemas"]["PaymentStatus"];
                event_emitted: components["schemas"]["EventType"] | null;
            };
        };
        DebugSignatureRequest: {
            /** @enum {string} */
            method: "GET" | "POST" | "PATCH" | "DELETE";
            path: string;
            /** @description Raw query string without the leading `?`; empty when none. */
            query: string;
            /** @description The exact raw body bytes as a string; empty for no body. */
            body: string;
            timestamp: number;
        };
        DebugSignatureResponse: {
            canonical_string: string;
            body_sha256: string;
            expected_signature: string;
        };
    };
    responses: {
        /** @description `validation` (`errors[]` populated) or `chain_unsupported`. */
        BadRequest: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `authentication_error`, `timestamp_out_of_range` (server time in `detail`) or `signature_invalid`. */
        Unauthorized: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `daily_limit_reached` (new payment creation only) or `billing_suspended` (never blocks sweeps, confirmations or reads). */
        PaymentRequired: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `permission_denied` (`required_scope`), `ip_not_allowed`, `account_suspended`, `feature_not_available` or `insufficient_plan`. */
        Forbidden: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `not_found` — a missing id or another app's id, indistinguishable by design. */
        NotFound: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `idempotency_conflict`, `idempotency_in_flight` (with `Retry-After`), `state_conflict` (`current_status`) or `quote_expired`. */
        Conflict: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `rate_limited`. */
        TooManyRequests: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                "Retry-After": components["headers"]["RetryAfter"];
                "RateLimit-Limit": components["headers"]["RateLimitLimit"];
                "RateLimit-Remaining": components["headers"]["RateLimitRemaining"];
                "RateLimit-Reset": components["headers"]["RateLimitReset"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `internal_error` — `request_id` is the support handle; retry with the same `Idempotency-Key`. */
        InternalError: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description `service_unavailable` — retry with backoff. */
        ServiceUnavailable: {
            headers: {
                "X-Request-Id": components["headers"]["XRequestId"];
                "Retry-After": components["headers"]["RetryAfter"];
                [name: string]: unknown;
            };
            content: {
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
        IdempotencyKeyRequired: components["schemas"]["IdempotencyKey"];
        /** @description Honored on every POST. Same semantics as the required form. */
        IdempotencyKeyOptional: components["schemas"]["IdempotencyKey"];
        Limit: number;
        /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
        Cursor: string;
        CreatedGte: string;
        CreatedLte: string;
    };
    requestBodies: never;
    headers: {
        /** @description Bare ULID correlation id, echoed on every response and carried as `request_id` in problem documents. */
        XRequestId: components["schemas"]["Ulid"];
        /** @description Present and `true` when this response was served from the idempotency store. */
        IdempotencyReplayed: boolean;
        /** @description Seconds to wait before retrying. */
        RetryAfter: number;
        /** @description Request quota per window (IETF RateLimit draft names, pinned per P-09). */
        RateLimitLimit: number;
        RateLimitRemaining: number;
        /** @description Seconds until the window resets. */
        RateLimitReset: number;
    };
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listPayments: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                status?: components["schemas"]["PaymentStatus"];
                chain?: components["schemas"]["Chain"];
                asset?: components["schemas"]["Asset"];
                link_id?: components["schemas"]["PaymentLinkId"];
                invoice_id?: components["schemas"]["InvoiceId"];
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of payments. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createPayment: {
        parameters: {
            query?: never;
            header: {
                /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
                "Idempotency-Key": components["parameters"]["IdempotencyKeyRequired"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PaymentCreateRequest"];
            };
        };
        responses: {
            /** @description Payment created. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            402: components["responses"]["PaymentRequired"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getPayment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The payment. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    cancelPayment: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The canceled payment. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    resolvePayment: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PaymentResolveRequest"];
            };
        };
        responses: {
            /** @description The payment after resolution. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payment"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listPaymentLinks: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                active?: boolean;
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of payment links. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentLinkList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createPaymentLink: {
        parameters: {
            query?: never;
            header: {
                /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
                "Idempotency-Key": components["parameters"]["IdempotencyKeyRequired"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PaymentLinkCreateRequest"];
            };
        };
        responses: {
            /** @description Payment link created. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentLink"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            402: components["responses"]["PaymentRequired"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getPaymentLink: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PaymentLinkId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The payment link. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentLink"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    deactivatePaymentLink: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["PaymentLinkId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The deactivated link. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaymentLink"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listInvoices: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                status?: components["schemas"]["InvoiceStatus"];
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of invoices. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvoiceList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createInvoice: {
        parameters: {
            query?: never;
            header: {
                /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
                "Idempotency-Key": components["parameters"]["IdempotencyKeyRequired"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InvoiceCreateRequest"];
            };
        };
        responses: {
            /** @description Invoice created as a draft. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invoice"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            402: components["responses"]["PaymentRequired"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getInvoice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The invoice. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invoice"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    finalizeInvoice: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The open invoice. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invoice"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    sendInvoice: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The invoice; `email.deliver` reflects the send. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invoice"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    voidInvoice: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["InvoiceId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The voided invoice. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invoice"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listPayouts: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of payouts. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PayoutList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createPayout: {
        parameters: {
            query?: never;
            header: {
                /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
                "Idempotency-Key": components["parameters"]["IdempotencyKeyRequired"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PayoutCreateRequest"];
            };
        };
        responses: {
            /** @description Payout created. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payout"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getPayout: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PayoutId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The payout. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Payout"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createPayoutBatch: {
        parameters: {
            query?: never;
            header: {
                /** @description Required on money-mutating creates. ≤255 ASCII characters; a UUIDv4 or ULID derived from your own order id. Replays within 24 h return the stored response with the `Idempotency-Replayed` header set to true. */
                "Idempotency-Key": components["parameters"]["IdempotencyKeyRequired"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PayoutBatchCreateRequest"];
            };
        };
        responses: {
            /** @description Batch accepted. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PayoutBatch"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getPayoutBatch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["PayoutBatchId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The batch. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PayoutBatch"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listPayoutBatchItems: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
            };
            header?: never;
            path: {
                id: components["schemas"]["PayoutBatchId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of the batch's payouts. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PayoutList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getCurrentApp: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The app that owns the calling key. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["App"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    updateCurrentApp: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AppUpdateRequest"];
            };
        };
        responses: {
            /** @description The updated app. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["App"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listApiKeys: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
            };
            header?: never;
            path: {
                app_id: components["schemas"]["AppId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of keys (never secrets). */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiKeyList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createApiKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                app_id: components["schemas"]["AppId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ApiKeyCreateRequest"];
            };
        };
        responses: {
            /** @description Key created; `secret` shown once. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiKeyWithSecret"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    deleteApiKey: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                app_id: components["schemas"]["AppId"];
                key_id: components["schemas"]["ApiKeyId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Revoked. A deleted key fails verification with `authentication_error`. */
            204: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    rotateApiKey: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                app_id: components["schemas"]["AppId"];
                key_id: components["schemas"]["ApiKeyId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The successor key; `secret` shown once. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApiKeyWithSecret"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listWebhookEndpoints: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of endpoints (secret hints only). */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookEndpointList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    createWebhookEndpoint: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WebhookEndpointCreateRequest"];
            };
        };
        responses: {
            /** @description Endpoint created; `secret` shown once. */
            201: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookEndpointWithSecret"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getWebhookEndpoint: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The endpoint. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookEndpoint"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    deleteWebhookEndpoint: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Removed. */
            204: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    updateWebhookEndpoint: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WebhookEndpointUpdateRequest"];
            };
        };
        responses: {
            /** @description The updated endpoint. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookEndpoint"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    rotateWebhookSecret: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The endpoint with its new `secret` (shown once). */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookEndpointWithSecret"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    testWebhookEndpoint: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["WebhookEndpointId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WebhookTestRequest"];
            };
        };
        responses: {
            /** @description The delivery attempt's outcome. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WebhookTestResult"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listEvents: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                type?: components["schemas"]["EventType"];
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of events. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EventList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getEvent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: components["schemas"]["EventId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Exactly the envelope that was or will be delivered. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Event"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listRates: {
        parameters: {
            query: {
                currency: components["schemas"]["Currency"];
                /** @description Comma-separated `ASSET:chain` pairs, e.g. `USDT:tron,USDC:base`. */
                pairs: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Rates for the requested pairs. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RateList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    getBalance: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The merchant's fee-ledger balance and today's usage. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Balance"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    listLedgerEntries: {
        parameters: {
            query?: {
                limit?: components["parameters"]["Limit"];
                /** @description Opaque, ULID-anchored. Treat as short-lived (valid ≥24 h). */
                cursor?: components["parameters"]["Cursor"];
                created_gte?: components["parameters"]["CreatedGte"];
                created_lte?: components["parameters"]["CreatedLte"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of ledger entries. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LedgerEntryList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    simulatePayment: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path: {
                id: components["schemas"]["PaymentId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SimulateRequest"];
            };
        };
        responses: {
            /** @description The transition that was applied. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SimulateResponse"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
    debugSignature: {
        parameters: {
            query?: never;
            header?: {
                /** @description Honored on every POST. Same semantics as the required form. */
                "Idempotency-Key"?: components["parameters"]["IdempotencyKeyOptional"];
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DebugSignatureRequest"];
            };
        };
        responses: {
            /** @description The server-side derivation. */
            200: {
                headers: {
                    "X-Request-Id": components["headers"]["XRequestId"];
                    "Idempotency-Replayed": components["headers"]["IdempotencyReplayed"];
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DebugSignatureResponse"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            429: components["responses"]["TooManyRequests"];
            500: components["responses"]["InternalError"];
            503: components["responses"]["ServiceUnavailable"];
        };
    };
}
