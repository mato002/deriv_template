import React from 'react';

export type TDisplayCurrency = 'USD' | 'KES';

const STORAGE_KEY = 'matech_display_currency';
const RATE_STORAGE_KEY = 'matech_usd_kes_rate';
const CHANGE_EVENT = 'matech-display-currency-change';

let cached_rate: number | null = null;
let rate_request: Promise<number | null> | null = null;

const readCurrency = (): TDisplayCurrency => {
    try {
        return localStorage.getItem(STORAGE_KEY) === 'KES' ? 'KES' : 'USD';
    } catch {
        return 'USD';
    }
};

const loadUsdKesRate = () => {
    if (cached_rate) return Promise.resolve(cached_rate);
    if (rate_request) return rate_request;
    rate_request = (async () => {
        try {
            const cached = JSON.parse(localStorage.getItem(RATE_STORAGE_KEY) || 'null') as
                | { rate?: number; saved_at?: number }
                | null;
            if (cached?.rate && Date.now() - Number(cached.saved_at || 0) < 24 * 60 * 60 * 1000) {
                cached_rate = cached.rate;
                return cached_rate;
            }
        } catch {
            // Ignore malformed or unavailable local storage.
        }
        try {
            const response = await fetch('https://api.frankfurter.dev/v2/rate/usd/kes');
            if (!response.ok) throw new Error(`KES exchange rate request failed (${response.status})`);
            const data = (await response.json()) as { rate?: number };
            if (!Number.isFinite(data.rate) || Number(data.rate) <= 0) throw new Error('Invalid KES exchange rate');
            cached_rate = Number(data.rate);
            try {
                localStorage.setItem(RATE_STORAGE_KEY, JSON.stringify({ rate: cached_rate, saved_at: Date.now() }));
            } catch {
                // The live rate remains usable for this session.
            }
            return cached_rate;
        } catch {
            try {
                const cached = JSON.parse(localStorage.getItem(RATE_STORAGE_KEY) || 'null') as { rate?: number } | null;
                cached_rate = cached?.rate && cached.rate > 0 ? cached.rate : null;
            } catch {
                cached_rate = null;
            }
            return cached_rate;
        } finally {
            rate_request = null;
        }
    })();
    return rate_request;
};

export const useCurrencyDisplay = () => {
    const [currency, setCurrencyState] = React.useState<TDisplayCurrency>(readCurrency);
    const [usd_kes_rate, setUsdKesRate] = React.useState<number | null>(cached_rate);

    React.useEffect(() => {
        const onChange = (event: Event) => setCurrencyState((event as CustomEvent<TDisplayCurrency>).detail);
        window.addEventListener(CHANGE_EVENT, onChange);
        void loadUsdKesRate().then(rate => {
            setUsdKesRate(rate);
            if (!rate && readCurrency() === 'KES') setCurrency('USD');
        });
        return () => window.removeEventListener(CHANGE_EVENT, onChange);
    }, []);

    const setCurrency = (value: TDisplayCurrency) => {
        try {
            localStorage.setItem(STORAGE_KEY, value);
        } catch {
            // The selection still applies for the current page session.
        }
        window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: value }));
    };

    return { currency, setCurrency, usd_kes_rate };
};

export const formatDisplayBalance = (amount: number, currency: TDisplayCurrency) =>
    new Intl.NumberFormat(currency === 'KES' ? 'en-KE' : 'en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(amount);

export const convertDisplayAmount = (
    amount: number,
    source_currency: string,
    display_currency: TDisplayCurrency,
    usd_kes_rate: number | null
) => {
    if (!Number.isFinite(amount) || source_currency === display_currency) return amount;
    if (!usd_kes_rate || !['USD', 'KES'].includes(source_currency)) return amount;
    return source_currency === 'USD' ? amount * usd_kes_rate : amount / usd_kes_rate;
};

export const formatDisplayAmount = (
    amount: number,
    source_currency: string,
    display_currency: TDisplayCurrency,
    usd_kes_rate: number | null
) => {
    const converted = convertDisplayAmount(amount, source_currency, display_currency, usd_kes_rate);
    if (['USD', 'KES'].includes(source_currency) && (source_currency === display_currency || usd_kes_rate)) {
        return formatDisplayBalance(converted, display_currency);
    }
    return `${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(converted)} ${source_currency}`;
};

export const useDisplayMoney = () => {
    const { currency, usd_kes_rate } = useCurrencyDisplay();
    return {
        currency,
        usd_kes_rate,
        formatAmount: (amount: number, source_currency: string) =>
            formatDisplayAmount(amount, source_currency, currency, usd_kes_rate),
    };
};
