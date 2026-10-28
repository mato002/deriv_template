import React from 'react';

import { useWS } from '@deriv/shared';

import { analyseDigits, TDigitScan } from './digit-scan';
import {
    analyseWalkForward,
    forecastNextDigit,
    TNextDigitForecast,
    TWalkForwardAnalysis,
} from './walk-forward-analysis';

type TTickHistoryResponse = {
    history?: { prices?: Array<string | number> };
    error?: { message?: string };
};

type TTickStreamResponse = {
    tick?: { quote?: string | number };
};

const emptyScan = (): TDigitScan => ({
    sample_size: 0,
    latest: 0,
    counts: Array.from({ length: 10 }, () => 0),
    even: 0,
    odd: 0,
    over: 0,
    under: 0,
    matches: 0,
    hottest: 0,
    coldest: 0,
    even_streak: 0,
    odd_streak: 0,
});

const useDigitScan = (symbol: string, barrier: number, match_digit: number, refresh_token = 0, sample_size = 100) => {
    const WS = useWS();
    const [quotes, setQuotes] = React.useState<string[]>([]);
    const [is_loading, setIsLoading] = React.useState(true);
    const [error, setError] = React.useState('');

    React.useEffect(() => {
        let is_mounted = true;
        let unsubscribe: (() => void) | undefined;

        const load = async () => {
            if ((!WS?.send && !WS?.getTicksHistory) || !symbol) {
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            setError('');
            setQuotes([]);

            try {
                const requestHistory = WS.getTicksHistory || WS.send;
                const history = (await requestHistory?.call(WS, {
                    ticks_history: symbol,
                    adjust_start_time: 1,
                    count: sample_size,
                    end: 'latest',
                    style: 'ticks',
                })) as TTickHistoryResponse;

                if (!is_mounted) return;
                if (history?.error?.message) {
                    setError(history.error.message);
                } else {
                    const prices = (history?.history?.prices || []).map(price => String(price)).slice(-sample_size);
                    setQuotes(prices);
                }
            } catch (err) {
                if (is_mounted) setError(err instanceof Error ? err.message : 'Could not load ticks');
            } finally {
                if (is_mounted) setIsLoading(false);
            }

            if (typeof WS.subscribeTicksHistory !== 'function') {
                if (is_mounted) setError('Live market data is not available on this connection.');
                return;
            }
            try {
                const subscription = WS.subscribeTicksHistory(
                    {
                        ticks_history: symbol,
                        adjust_start_time: 1,
                        count: 1,
                        end: 'latest',
                        style: 'ticks',
                        subscribe: 1,
                    },
                    (response: TTickStreamResponse) => {
                        if (!is_mounted || response?.tick?.quote == null) return;
                        const quote = String(response.tick.quote);
                        setQuotes(previous => [...previous.slice(-(sample_size - 1)), quote]);
                    }
                );
                unsubscribe = () => subscription?.unsubscribe?.();
            } catch (err) {
                if (is_mounted) setError(err instanceof Error ? err.message : 'Could not subscribe to live ticks');
            }
        };

        load();

        return () => {
            is_mounted = false;
            unsubscribe?.();
        };
    }, [WS, symbol, refresh_token, sample_size]);

    const scan = React.useMemo(
        () => (quotes.length ? analyseDigits(quotes, barrier, match_digit) : emptyScan()),
        [quotes, barrier, match_digit]
    );
    const next_digit_forecast: TNextDigitForecast | null = React.useMemo(() => forecastNextDigit(quotes), [quotes]);
    const walk_forward: TWalkForwardAnalysis = React.useMemo(() => analyseWalkForward(quotes, undefined, 20), [quotes]);

    return { scan, quotes, next_digit_forecast, walk_forward, is_loading, error };
};

export default useDigitScan;
