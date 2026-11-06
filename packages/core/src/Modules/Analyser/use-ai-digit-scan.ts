/**
 * Enhanced WebSocket hook for AI-powered digit analysis
 * Supports dynamic sample sizes and rolling buffer
 */

import React from 'react';

import { useWS } from '@deriv/shared';

import { lastDigitFromQuote } from './digit-scan';
import { buildMarkovMatrix, getCategoryProbability, getTopPredictions } from './markov-probabilities';

type TTickHistoryResponse = {
    history?: { prices?: Array<string | number> };
    pip_size?: number;
    error?: { message?: string };
};

type TTickStreamResponse = {
    tick?: { quote?: string | number; pip_size?: number };
};

export type TSampleSize = 100 | 120 | 500 | 1000 | 5000;

export type TAIDigitScan = {
    sample_size: number;
    latest: number;
    counts: number[];
    even: number;
    odd: number;
    over: number;
    under: number;
    hottest: number;
    coldest: number;
    even_streak: number;
    odd_streak: number;
    over_streak: number;
    under_streak: number;
    cold_digits: number[];
    z_scores: number[];
    markovMatrix: ReturnType<typeof buildMarkovMatrix>;
    topPredictions: ReturnType<typeof getTopPredictions>;
    evenProbability: number;
    oddProbability: number;
    overProbability: number;
    underProbability: number;
};

const emptyScan = (): TAIDigitScan => ({
    sample_size: 0,
    latest: 0,
    counts: Array.from({ length: 10 }, () => 0),
    even: 0,
    odd: 0,
    over: 0,
    under: 0,
    hottest: 0,
    coldest: 0,
    even_streak: 0,
    odd_streak: 0,
    over_streak: 0,
    under_streak: 0,
    cold_digits: [],
    z_scores: Array.from({ length: 10 }, () => 0),
    markovMatrix: {
        transitions: [],
        evenAfterDigit: {},
        oddAfterDigit: {},
        overAfterDigit: {},
        underAfterDigit: {},
    },
    topPredictions: [],
    evenProbability: 0.5,
    oddProbability: 0.5,
    overProbability: 0.5,
    underProbability: 0.5,
});

const useAIDigitScan = (symbol: string, sampleSize: TSampleSize = 1000) => {
    const WS = useWS();
    const [quotes, setQuotes] = React.useState<number[]>([]);
    const [quotePrecision, setQuotePrecision] = React.useState<number | undefined>(undefined);
    const [is_loading, setIsLoading] = React.useState(true);
    const [error, setError] = React.useState('');
    const [connection_status, setConnectionStatus] = React.useState<'connected' | 'disconnected' | 'connecting'>(
        'disconnected'
    );

    React.useEffect(() => {
        let is_mounted = true;
        let unsubscribe: (() => void) | undefined;

        const load = async () => {
            if ((!WS?.send && !WS?.getTicksHistory) || !symbol) {
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            setConnectionStatus('connecting');
            setError('');
            setQuotes([]);
            setQuotePrecision(undefined);

            try {
                const requestHistory = WS.getTicksHistory || WS.send;
                const history = (await requestHistory?.call(WS, {
                    ticks_history: symbol,
                    adjust_start_time: 1,
                    count: sampleSize,
                    end: 'latest',
                    style: 'ticks',
                })) as TTickHistoryResponse;

                if (!is_mounted) return;
                if (history?.error?.message) {
                    setError(history.error.message);
                    setConnectionStatus('disconnected');
                } else {
                    const rawPrices = history?.history?.prices || [];
                    const inferredPrecision = rawPrices.reduce((max, price) => {
                        const decimalPlaces = String(price).split('.')[1]?.length || 0;
                        return Math.max(max, decimalPlaces);
                    }, 0);
                    const precision = typeof history?.pip_size === 'number' ? history.pip_size : inferredPrecision;
                    const prices = rawPrices.map(price => Number(price));
                    setQuotes(prices);
                    setQuotePrecision(precision);
                    setConnectionStatus('connected');
                }
            } catch (err) {
                if (is_mounted) {
                    setError(err instanceof Error ? err.message : 'Could not load ticks');
                    setConnectionStatus('disconnected');
                }
            } finally {
                if (is_mounted) setIsLoading(false);
            }

            if (typeof WS.subscribeTicksHistory !== 'function') {
                if (is_mounted) {
                    setError('Live market data is not available on this connection.');
                    setConnectionStatus('disconnected');
                }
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
                        const quote = Number(response.tick.quote);
                        if (Number.isInteger(response.tick.pip_size)) setQuotePrecision(response.tick.pip_size);
                        setQuotes(previous => {
                            const newQuotes = [...previous, quote];
                            // Keep rolling buffer at sampleSize
                            return newQuotes.slice(-sampleSize);
                        });
                    }
                );
                unsubscribe = () => subscription?.unsubscribe?.();
            } catch (err) {
                if (is_mounted) {
                    setError(err instanceof Error ? err.message : 'Could not subscribe to live ticks');
                    setConnectionStatus('disconnected');
                }
            }
        };

        load();

        return () => {
            is_mounted = false;
            unsubscribe?.();
        };
    }, [WS, symbol, sampleSize]);

    const scan = React.useMemo(() => {
        if (quotes.length === 0) return emptyScan();

        const digits = quotes.map(quote => lastDigitFromQuote(quote, quotePrecision));
        const counts = Array.from({ length: 10 }, () => 0);
        digits.forEach(digit => {
            counts[digit] += 1;
        });

        const even = digits.filter(digit => digit % 2 === 0).length;
        const odd = digits.length - even;
        const over = digits.filter(digit => digit > 4).length;
        const under = digits.filter(digit => digit < 5).length;

        let hottest = 0;
        let coldest = 0;
        counts.forEach((count, digit) => {
            if (count >= counts[hottest]) hottest = digit;
            if (count <= counts[coldest]) coldest = digit;
        });

        // Calculate streaks
        let even_streak = 0;
        let odd_streak = 0;
        let over_streak = 0;
        let under_streak = 0;

        for (let i = digits.length - 1; i >= 0; i--) {
            if (digits[i] % 2 === 0) {
                if (odd_streak) break;
                even_streak += 1;
            } else {
                if (even_streak) break;
                odd_streak += 1;
            }
        }

        for (let i = digits.length - 1; i >= 0; i--) {
            if (digits[i] > 4) {
                if (under_streak) break;
                over_streak += 1;
            } else {
                if (over_streak) break;
                under_streak += 1;
            }
        }

        // Calculate cold digits (not seen in last 30 ticks)
        const recentDigits = digits.slice(-30);
        const cold_digits = Array.from({ length: 10 }, (_, i) => i).filter(digit => !recentDigits.includes(digit));

        // Calculate Z-scores for digit distribution
        const expectedCount = digits.length / 10;
        const z_scores = counts.map(count => {
            const variance = expectedCount * 0.9; // Binomial variance approximation
            const stdDev = Math.sqrt(variance);
            return stdDev > 0 ? (count - expectedCount) / stdDev : 0;
        });

        // Build Markov matrix
        const markovMatrix = buildMarkovMatrix(digits);
        const latest = digits[digits.length - 1] ?? 0;
        const topPredictions = getTopPredictions(latest, markovMatrix);
        const evenProbability = getCategoryProbability(latest, markovMatrix, 'even');
        const oddProbability = getCategoryProbability(latest, markovMatrix, 'odd');
        const overProbability = getCategoryProbability(latest, markovMatrix, 'over');
        const underProbability = getCategoryProbability(latest, markovMatrix, 'under');

        return {
            sample_size: digits.length,
            latest,
            counts,
            even,
            odd,
            over,
            under,
            hottest,
            coldest,
            even_streak,
            odd_streak,
            over_streak,
            under_streak,
            cold_digits,
            z_scores,
            markovMatrix,
            topPredictions,
            evenProbability,
            oddProbability,
            overProbability,
            underProbability,
        };
    }, [quotes, quotePrecision]);

    return {
        scan,
        quotes,
        quote_precision: quotePrecision,
        is_loading,
        error,
        connection_status,
        latest_quote: quotes.length ? quotes[quotes.length - 1] : null,
    };
};

export default useAIDigitScan;
