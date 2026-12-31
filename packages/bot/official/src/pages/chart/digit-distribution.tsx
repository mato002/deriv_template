import React from 'react';
import { observer } from 'mobx-react-lite';

import { localize } from '@deriv-com/translations';

import { api_base } from '@/external/bot-skeleton/services/api/api-base';
import chart_api from '@/external/bot-skeleton/services/api/chart-api';
import { useStore } from '@/hooks/useStore';

import './digit-distribution.scss';

type TMarket = {
    symbol: string;
    display_name: string;
    pip?: number;
    market?: string;
};

type TTick = { quote: number | string; epoch?: number };
type TMarketResponse = {
    error?: { message?: string };
    active_symbols?: TMarket[];
    history?: { prices?: Array<number | string>; times?: number[] };
    subscription?: { id?: string };
};
type TMarketApi = {
    connection: WebSocket;
    send: (request: Record<string, unknown>) => Promise<TMarketResponse>;
    forget: (subscription_id: string) => Promise<unknown>;
};

const TICK_OPTIONS = [100, 250, 500, 1000];
const MARKET_REQUEST_TIMEOUT = 10000;

const withTimeout = <T,>(request: Promise<T>, message: string) => {
    let timeout: number | undefined;
    return Promise.race([
        request,
        new Promise<T>((_, reject) => {
            timeout = window.setTimeout(() => reject(new Error(message)), MARKET_REQUEST_TIMEOUT);
        }),
    ]).finally(() => {
        if (timeout !== undefined) window.clearTimeout(timeout);
    });
};

const getLastDigit = (quote: number | string, pip?: number) => {
    const numeric_quote = Number(quote);
    const precision = pip && pip > 0 ? Math.max(0, Math.min(8, Math.round(-Math.log10(pip)))) : 2;
    return Number(numeric_quote.toFixed(precision).replace('.', '').slice(-1));
};

const percentage = (part: number, total: number) => (total ? Math.round((part / total) * 1000) / 10 : 50);

const DigitDistribution = observer(() => {
    const { chart_store } = useStore();
    const [markets, setMarkets] = React.useState<TMarket[]>([]);
    const [symbol, setSymbol] = React.useState(chart_store.symbol || '');
    const [tick_count, setTickCount] = React.useState(1000);
    const [ticks, setTicks] = React.useState<TTick[]>([]);
    const [is_loading, setIsLoading] = React.useState(true);
    const [market_api, setMarketApi] = React.useState<TMarketApi | null>(null);
    const [error, setError] = React.useState('');
    const subscription_ref = React.useRef<{ id: string; listener: (event: MessageEvent) => void } | undefined>(
        undefined
    );
    const market = markets.find(item => item.symbol === symbol);

    React.useEffect(() => {
        let cancelled = false;
        const load_markets = async () => {
            setIsLoading(true);
            setError('');
            try {
                // Embedded Bot pages already receive the platform's live API through
                // the host bridge. Reuse it so this modal follows the same connection
                // and market catalogue as the workspace and other trading pages.
                let api = api_base.api as unknown as TMarketApi | null;
                if (!api) {
                    await chart_api.init();
                    api = chart_api.api as TMarketApi | null;
                }
                const connection = api?.connection;
                if (!api || !connection) throw new Error(localize('Could not connect to the market data service.'));
                if (connection.readyState !== WebSocket.OPEN) {
                    await new Promise<void>((resolve, reject) => {
                        const timeout = window.setTimeout(
                            () => reject(new Error(localize('Market data connection timed out.'))),
                            10000
                        );
                        const cleanup = () => {
                            window.clearTimeout(timeout);
                            connection.removeEventListener('open', on_open);
                            connection.removeEventListener('error', on_error);
                        };
                        const on_open = () => {
                            cleanup();
                            resolve();
                        };
                        const on_error = () => {
                            cleanup();
                            reject(new Error(localize('Could not connect to the market data service.')));
                        };
                        connection.addEventListener('open', on_open, { once: true });
                        connection.addEventListener('error', on_error, { once: true });
                        if (connection.readyState === WebSocket.OPEN) on_open();
                    });
                }
                if (!cancelled) setMarketApi(api);
                // Prefer the app's shared catalogue so this modal uses the same markets
                // as the bot blocks and other trading pages.
                let active_symbols = api_base.active_symbols as TMarket[];
                if (!active_symbols.length && api_base.active_symbols_promise) {
                    await withTimeout(
                        api_base.active_symbols_promise,
                        localize('Market list is taking too long to load. Please try again.')
                    );
                    active_symbols = api_base.active_symbols as TMarket[];
                }
                if (!active_symbols.length) {
                    // Public symbol data is available while logged out too. Bound this
                    // fallback request so the dialog can always leave its loading state.
                    const response = await withTimeout(
                        api.send({ active_symbols: 'brief' }),
                        localize('Market list is taking too long to load. Please try again.')
                    );
                    if (response?.error) throw new Error(response.error.message || localize('Could not load markets.'));
                    active_symbols = response?.active_symbols || [];
                }
                const available_markets = active_symbols
                    .filter((item: TMarket) => item.symbol && item.display_name && item.market === 'synthetic_index')
                    .sort((a: TMarket, b: TMarket) => a.display_name.localeCompare(b.display_name));
                if (!cancelled) {
                    setMarkets(available_markets);
                    setSymbol(current =>
                        available_markets.some((item: TMarket) => item.symbol === current)
                            ? current
                            : available_markets.find((item: TMarket) => item.symbol === '1HZ10V')?.symbol ||
                              available_markets[0]?.symbol ||
                              ''
                    );
                    if (!available_markets.length) setError(localize('No synthetic markets are available.'));
                }
            } catch (load_error) {
                if (!cancelled)
                    setError(load_error instanceof Error ? load_error.message : localize('Could not load markets.'));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load_markets();
        return () => {
            cancelled = true;
        };
    }, []);

    React.useEffect(() => {
        let cancelled = false;
        if (subscription_ref.current?.listener) {
            market_api?.connection?.removeEventListener('message', subscription_ref.current.listener);
        }
        if (subscription_ref.current?.id) market_api?.forget(subscription_ref.current.id).catch(() => undefined);
        subscription_ref.current = undefined;
        setTicks([]);
        if (!market_api || !symbol) return undefined;

        const subscribe = async () => {
            try {
                const response = await market_api.send({
                    ticks_history: symbol,
                    count: tick_count,
                    end: 'latest',
                    style: 'ticks',
                    subscribe: 1,
                });
                if (cancelled) {
                    if (response?.subscription?.id) market_api.forget(response.subscription.id).catch(() => undefined);
                    return;
                }
                if (response?.error)
                    throw new Error(response.error.message || localize('Could not load tick history.'));
                const prices = response?.history?.prices || [];
                const times = response?.history?.times || [];
                setTicks(prices.map((quote: number | string, index: number) => ({ quote, epoch: times[index] })));
                setError('');
                const subscription_id = response?.subscription?.id;
                if (subscription_id) {
                    const listener = (event: MessageEvent) => {
                        try {
                            const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                            if (data?.subscription?.id !== subscription_id || data?.tick?.quote === undefined) return;
                            setTicks(current =>
                                [...current, { quote: data.tick.quote, epoch: data.tick.epoch }].slice(-tick_count)
                            );
                        } catch {
                            // Ignore non-JSON frames from the shared WebSocket.
                        }
                    };
                    market_api.connection.addEventListener('message', listener);
                    subscription_ref.current = { id: subscription_id, listener };
                }
            } catch (subscribe_error) {
                if (!cancelled)
                    setError(
                        subscribe_error instanceof Error
                            ? subscribe_error.message
                            : localize('Could not load tick history.')
                    );
            }
        };
        subscribe();
        return () => {
            cancelled = true;
            if (subscription_ref.current?.listener) {
                market_api.connection.removeEventListener('message', subscription_ref.current.listener);
            }
            if (subscription_ref.current?.id) market_api.forget(subscription_ref.current.id).catch(() => undefined);
            subscription_ref.current = undefined;
        };
    }, [market_api, symbol, tick_count]);

    const digit_history = ticks.map(tick => getLastDigit(tick.quote, market?.pip));
    const digit_counts = Array.from({ length: 10 }, (_, digit) => digit_history.filter(item => item === digit).length);
    const even_count = digit_history.filter(digit => digit % 2 === 0).length;
    const odd_count = digit_history.length - even_count;
    const rises = ticks
        .slice(1)
        .reduce((count, tick, index) => count + (Number(tick.quote) > Number(ticks[index].quote) ? 1 : 0), 0);
    const falls = ticks
        .slice(1)
        .reduce((count, tick, index) => count + (Number(tick.quote) < Number(ticks[index].quote) ? 1 : 0), 0);
    const over = digit_history.filter(digit => digit > 4).length;
    const under = digit_history.length - over;
    const latest_price = ticks[ticks.length - 1]?.quote;
    const price_precision = market?.pip ? Math.max(0, Math.min(8, Math.round(-Math.log10(market.pip)))) : 2;

    const render_bar = (left_label: string, left_value: number, right_label: string, right_value: number) => {
        const left_percentage = percentage(left_value, left_value + right_value);
        return (
            <div className='digit-distribution__bar-card'>
                <div className='digit-distribution__bar-labels'>
                    <span>
                        {left_label} {left_percentage.toFixed(1)}%
                    </span>
                    <span>
                        {right_label} {(100 - left_percentage).toFixed(1)}%
                    </span>
                </div>
                <div className='digit-distribution__bar-track'>
                    <span style={{ width: `${left_percentage}%` }} />
                </div>
            </div>
        );
    };

    return (
        <section className='digit-distribution' aria-label={localize('Digit Distribution')}>
            <div className='digit-distribution__controls'>
                <label>
                    <span>{localize('Selected market')}</span>
                    <select
                        value={symbol}
                        onChange={event => setSymbol(event.target.value)}
                        disabled={is_loading || !markets.length}
                    >
                        {markets.map(item => (
                            <option key={item.symbol} value={item.symbol}>
                                {item.display_name}
                            </option>
                        ))}
                    </select>
                </label>
                <label className='digit-distribution__tick-select'>
                    <span>{localize('Ticks')}</span>
                    <select value={tick_count} onChange={event => setTickCount(Number(event.target.value))}>
                        {TICK_OPTIONS.map(count => (
                            <option key={count} value={count}>
                                {count}
                            </option>
                        ))}
                    </select>
                </label>
                <div className='digit-distribution__price'>
                    <span>{localize('Current price')}</span>
                    <strong>{latest_price === undefined ? '—' : Number(latest_price).toFixed(price_precision)}</strong>
                </div>
            </div>
            {error ? (
                <div className='digit-distribution__message' role='status'>
                    {error}
                </div>
            ) : null}
            {!error && is_loading ? (
                <div className='digit-distribution__message' role='status'>
                    {localize('Retrieving market data…')}
                </div>
            ) : null}
            {!error && !is_loading && (
                <React.Fragment>
                    <div className='digit-distribution__digits'>
                        {digit_counts.map((count, digit) => {
                            const frequency = digit_history.length ? percentage(count, digit_history.length) : 0;
                            const is_latest = digit_history[digit_history.length - 1] === digit;
                            return (
                                <div
                                    className={`digit-distribution__digit${is_latest ? ' digit-distribution__digit--latest' : ''}`}
                                    key={digit}
                                    style={{ '--frequency': `${frequency}%` } as React.CSSProperties}
                                >
                                    <span className='digit-distribution__digit-value'>{digit}</span>
                                    <span className='digit-distribution__digit-rate'>{frequency.toFixed(1)}%</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className='digit-distribution__recent' aria-label={localize('Most recent digits')}>
                        {digit_history.slice(-10).map((digit, index) => (
                            <span
                                className={`digit-distribution__recent-digit${digit % 2 === 0 ? ' is-even' : ' is-odd'}`}
                                key={`${index}-${digit}`}
                            >
                                {digit}
                            </span>
                        ))}
                    </div>
                    <div className='digit-distribution__bars'>
                        {render_bar(localize('Even'), even_count, localize('Odd'), odd_count)}
                        {render_bar(localize('Rise'), rises, localize('Fall'), falls)}
                        {render_bar(localize('Over 4'), over, localize('Under 5'), under)}
                    </div>
                </React.Fragment>
            )}
        </section>
    );
});

export default DigitDistribution;
