import React from 'react';
import { useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { Button, Text } from '@deriv/components';
import { getSavedStrategies, queueBotParameters, redirectToLogin, routes, useWS } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from '../Dashboard/load-strategy-modal';

import { lastDigitFromQuote, pct } from './digit-scan';
import useDigitScan from './use-digit-scan';

const MARKETS = [
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
];

type TEntryGate = {
    digit: number;
    long_pct: number;
    short_pct: number;
    absence_gap: number;
    next_tick_pct: number;
    transition_samples: number;
    has_predictive_edge: boolean;
    long_ranked_first: boolean;
    short_ranked_first: boolean;
    passed: boolean;
};

const getEntryGate = (quotes: string[], digit: number): TEntryGate | null => {
    const digits = quotes.slice(-100).map(quote => lastDigitFromQuote(quote));
    if (digits.length < 100) return null;
    const counts = (sample: number[]) =>
        Array.from({ length: 10 }, (_, target) => sample.filter(value => value === target).length);
    const long_counts = counts(digits);
    const short_counts = counts(digits.slice(-25));
    let absence_gap = 0;
    for (let index = digits.length - 1; index >= 0 && digits[index] !== digit; index--) absence_gap++;
    const long_pct = long_counts[digit];
    const short_pct = (short_counts[digit] / 25) * 100;
    const current_digit = digits[digits.length - 1];
    let transition_samples = 0;
    let target_transitions = 0;
    for (let index = 1; index < digits.length; index++) {
        if (digits[index - 1] === current_digit) {
            transition_samples++;
            if (digits[index] === digit) target_transitions++;
        }
    }
    // Laplace smoothing avoids displaying a 0%/100% estimate from a tiny sample.
    const next_tick_pct = ((target_transitions + 1) / (transition_samples + 10)) * 100;
    const historical_baseline_pct = ((long_counts[digit] + 1) / (digits.length + 10)) * 100;
    const has_predictive_edge = next_tick_pct >= 14.5 && next_tick_pct > historical_baseline_pct;
    const long_ranked_first = long_counts[digit] === Math.max(...long_counts);
    const short_ranked_first = short_counts[digit] === Math.max(...short_counts);
    return {
        digit,
        long_pct,
        short_pct,
        absence_gap,
        next_tick_pct,
        transition_samples,
        has_predictive_edge,
        long_ranked_first,
        short_ranked_first,
        passed:
            long_pct >= 18 &&
            short_pct >= 12 &&
            transition_samples >= 5 &&
            has_predictive_edge &&
            long_ranked_first &&
            short_ranked_first &&
            absence_gap >= 3 &&
            absence_gap <= 6,
    };
};

const hottestDigitInGroup = (counts: number[], includes: (digit: number) => boolean) =>
    counts.reduce((hottest, count, digit) =>
        includes(digit) && (hottest < 0 || count > counts[hottest]) ? digit : hottest, -1);

type TTradeFocus = 'even_odd' | 'over_under' | 'match_diff';

type TSignalCard = {
    type: 'OVER' | 'UNDER' | 'EVEN' | 'ODD' | 'MATCHES' | 'DIFFERS';
    barrier: number;
    label: string;
    state: 'buy' | 'danger' | 'neutral';
    risk_pct: number;
    win_pct: number;
    win_metric_label?: string;
    risk_metric_label?: string;
};

const makeSignalCard = (
    type: TSignalCard['type'],
    barrier: number,
    label: string,
    losing_count: number,
    total: number,
    expected_loss_pct: number
): TSignalCard => {
    const risk_pct = total ? (losing_count / total) * 100 : 0;
    const state =
        total < 100
            ? 'neutral'
            : risk_pct > expected_loss_pct + 3
              ? 'danger'
              : risk_pct < expected_loss_pct - 2.5
                ? 'buy'
                : 'neutral';
    return {
        type,
        barrier,
        label,
        state,
        risk_pct,
        win_pct: total ? 100 - risk_pct : 0,
    };
};

const DigitRadar = ({
    counts,
    sample_size,
    entry_gate,
    focus,
    barrier,
    target_digit,
}: {
    counts: number[];
    sample_size: number;
    entry_gate: TEntryGate | null;
    focus: TTradeFocus;
    barrier: number;
    target_digit: number;
}) => {
    const percentages = counts.map(count => (sample_size ? (count / sample_size) * 100 : 0));
    const maximum = percentages[target_digit] || 0;
    const point = (radius: number, digit: number) => {
        const angle = ((digit * 36 - 90) * Math.PI) / 180;
        return { x: 150 + radius * Math.cos(angle), y: 150 + radius * Math.sin(angle) };
    };

    return (
        <div className='dt-analyser__radar-wrap'>
            <div className='dt-analyser__radar-face'>
                <svg
                    className='dt-analyser__radar'
                    viewBox='0 0 300 300'
                    role='img'
                    aria-label='Live digit frequency radar'
                >
                    <circle cx='150' cy='150' r='112' />
                    <circle cx='150' cy='150' r='76' />
                    <circle cx='150' cy='150' r='40' />
                    {percentages.map((value, digit) => {
                        const start = point(40, digit);
                        const end = point(48 + (Math.min(value, 20) / 20) * 62, digit);
                        return (
                            <line
                                key={digit}
                                className={classNames('dt-analyser__radar-ray', {
                                    'dt-analyser__radar-ray--hot': digit === target_digit,
                                    'dt-analyser__radar-ray--even': focus === 'even_odd' && digit % 2 === 0,
                                    'dt-analyser__radar-ray--odd': focus === 'even_odd' && digit % 2 !== 0,
                                    'dt-analyser__radar-ray--over': focus === 'over_under' && digit > barrier,
                                    'dt-analyser__radar-ray--under': focus === 'over_under' && digit < barrier,
                                    'dt-analyser__radar-ray--barrier': focus === 'over_under' && digit === barrier,
                                })}
                                x1={start.x}
                                y1={start.y}
                                x2={end.x}
                                y2={end.y}
                            />
                        );
                    })}
                    <line
                        className={`dt-analyser__radar-needle${focus === 'match_diff' && entry_gate?.passed ? ' dt-analyser__radar-needle--signal' : ''}`}
                        x1='150'
                        y1='150'
                        x2='150'
                        y2='48'
                        transform={`rotate(${target_digit * 36} 150 150)`}
                    />
                    <circle className='dt-analyser__radar-hub' cx='150' cy='150' r='6' />
                </svg>
                {percentages.map((value, digit) => {
                    const position = point(132, digit);
                    return (
                        <span
                            key={digit}
                            className={`dt-analyser__radar-label${digit === target_digit ? ' dt-analyser__radar-label--hot' : ''}`}
                            style={{ left: `${(position.x / 300) * 100}%`, top: `${(position.y / 300) * 100}%` }}
                        >
                            {digit}
                            <small>{value.toFixed(0)}%</small>
                        </span>
                    );
                })}
                <div className='dt-analyser__radar-hud' aria-live='polite'>
                    <span>{focus === 'match_diff' ? (entry_gate?.passed ? 'GATE PASSED' : 'SCANNING') : 'TOP DIGIT'}</span>
                    <strong>
                        {target_digit} · {maximum.toFixed(1)}%
                    </strong>
                    <small>{sample_size}/100 recent ticks</small>
                </div>
            </div>
            <div className={`dt-analyser__radar-legend dt-analyser__radar-legend--${focus}`}>
                {focus === 'even_odd' ? (
                    <>
                        <span><i />Even digits</span>
                        <span><i />Odd digits</span>
                    </>
                ) : focus === 'over_under' ? (
                    <>
                        <span><i />Under {barrier}</span>
                        <span><i />Over {barrier}</span>
                    </>
                ) : (
                    <span><i />Selected digit</span>
                )}
            </div>
        </div>
    );
};

const Analyser = observer(() => {
    const history = useHistory();
    const { client, common } = useStore();
    const websocket = useWS();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [focus, setFocus] = React.useState<TTradeFocus>('even_odd');
    const [barrier, setBarrier] = React.useState(5);
    const [is_load_open, setIsLoadOpen] = React.useState(false);
    const [is_analysis_open, setIsAnalysisOpen] = React.useState(false);
    const [strategies, setStrategies] = React.useState<TSavedStrategy[]>(getSavedStrategies());
    const [follow_scan, setFollowScan] = React.useState(true);
    const [refresh_token, setRefreshToken] = React.useState(0);
    const [toast_alerts_enabled, setToastAlertsEnabled] = React.useState(
        () => localStorage.getItem('analyser_gate_toasts') !== 'false'
    );
    const [sound_alerts_enabled, setSoundAlertsEnabled] = React.useState(
        () => localStorage.getItem('analyser_gate_sound') === 'true'
    );
    const [gate_toast, setGateToast] = React.useState<{ id: string; message: string } | null>(null);
    const [is_running_signal, setIsRunningSignal] = React.useState(false);
    const [stop_signal_bot, setStopSignalBot] = React.useState<(() => void) | null>(null);
    const [signal_run_error, setSignalRunError] = React.useState('');

    React.useEffect(() => {
        if (!is_analysis_open) return undefined;
        const close_on_escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsAnalysisOpen(false);
        };
        window.addEventListener('keydown', close_on_escape);
        return () => window.removeEventListener('keydown', close_on_escape);
    }, [is_analysis_open]);
    const scan_10 = useDigitScan('1HZ10V', barrier, 0, refresh_token);
    const scan_25 = useDigitScan('1HZ25V', barrier, 0, refresh_token);
    const scan_50 = useDigitScan('1HZ50V', barrier, 0, refresh_token);
    const scan_75 = useDigitScan('1HZ75V', barrier, 0, refresh_token);
    const scan_100 = useDigitScan('1HZ100V', barrier, 0, refresh_token);
    const scans_by_symbol = {
        '1HZ10V': scan_10,
        '1HZ25V': scan_25,
        '1HZ50V': scan_50,
        '1HZ75V': scan_75,
        '1HZ100V': scan_100,
    };
    const { scan, quotes, next_digit_forecast, walk_forward, is_loading, error } =
        scans_by_symbol[symbol as keyof typeof scans_by_symbol];
    const possible_next_digits =
        next_digit_forecast?.probabilities
            .map((probability, digit) => ({ digit, probability }))
            .sort((left, right) => right.probability - left.probability)
            .slice(0, 3) || [];

    const qualified_market_signals = MARKETS.flatMap(market => {
        const market_scan = scans_by_symbol[market.symbol as keyof typeof scans_by_symbol];
        return Array.from({ length: 10 }, (_, digit) => {
            const gate = getEntryGate(market_scan.quotes, digit);
            return gate?.passed ? { symbol: market.symbol, market_name: market.name, gate } : null;
        }).filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);
    }).sort((a, b) =>
        b.gate.next_tick_pct - b.gate.long_pct - (a.gate.next_tick_pct - a.gate.long_pct)
    );
    const qualified_signal = qualified_market_signals[0] || null;
    const qualified_symbol = qualified_signal?.symbol;
    const selected_gate =
        qualified_signal?.symbol === symbol ? qualified_signal.gate : getEntryGate(quotes, scan.hottest);
    const selected_market_name = MARKETS.find(market => market.symbol === symbol)?.name || symbol;

    const previous_gate_ids = React.useRef<Set<string> | null>(null);
    React.useEffect(() => {
        const current_gate_ids = new Set(
            qualified_market_signals.map(signal => `${signal.symbol}:${signal.gate.digit}`)
        );
        const newly_opened = previous_gate_ids.current
            ? qualified_market_signals.find(signal => !previous_gate_ids.current?.has(`${signal.symbol}:${signal.gate.digit}`))
            : undefined;
        previous_gate_ids.current = current_gate_ids;
        if (!newly_opened) return;

        const message = `Digit ${newly_opened.gate.digit} Gate Opened · ${newly_opened.gate.long_pct.toFixed(1)}% Match · ${newly_opened.market_name}`;
        if (toast_alerts_enabled) {
            setGateToast({ id: `${newly_opened.symbol}:${newly_opened.gate.digit}:${Date.now()}`, message });
        }
        if (sound_alerts_enabled && typeof window !== 'undefined' && window.AudioContext) {
            try {
                const audio = new window.AudioContext();
                const oscillator = audio.createOscillator();
                const gain = audio.createGain();
                oscillator.type = 'sine';
                oscillator.frequency.value = 740;
                gain.gain.setValueAtTime(0.0001, audio.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.24);
                oscillator.connect(gain);
                gain.connect(audio.destination);
                oscillator.start();
                oscillator.stop(audio.currentTime + 0.26);
                oscillator.onended = () => void audio.close();
            } catch {
                // Browser audio may be blocked; gate notifications remain available in the page.
            }
        }
    }, [qualified_market_signals, sound_alerts_enabled, toast_alerts_enabled]);

    React.useEffect(() => {
        if (!gate_toast) return undefined;
        const timeout = window.setTimeout(() => setGateToast(null), 6000);
        return () => window.clearTimeout(timeout);
    }, [gate_toast]);

    React.useEffect(() => {
        if (follow_scan && qualified_symbol && symbol !== qualified_symbol) {
            setSymbol(qualified_symbol);
        }
    }, [follow_scan, qualified_symbol, symbol]);

    const even_pct = pct(scan.even, scan.sample_size);
    const odd_pct = pct(scan.odd, scan.sample_size);
    const over_pct = pct(scan.over, scan.sample_size);
    const under_pct = pct(scan.under, scan.sample_size);
    const max_count = Math.max(...scan.counts, 1);
    const scanner_signal = qualified_signal;
    const leading_parity = even_pct >= odd_pct ? 'even' : 'odd';
    const leading_parity_digit = hottestDigitInGroup(scan.counts, digit =>
        leading_parity === 'even' ? digit % 2 === 0 : digit % 2 !== 0
    );
    const leading_over_under = scan.over >= scan.under ? 'over' : 'under';
    const leading_over_under_digit = hottestDigitInGroup(scan.counts, digit =>
        leading_over_under === 'over' ? digit > barrier : digit < barrier
    );
    const target_digit =
        focus === 'match_diff'
            ? scanner_signal?.gate.digit ?? scan.hottest
            : focus === 'even_odd'
              ? Math.max(leading_parity_digit, 0)
              : Math.max(leading_over_under_digit, 0);
    let over_under_streak = 0;
    for (let index = quotes.length - 1; index >= 0; index--) {
        const digit = lastDigitFromQuote(quotes[index]);
        const is_on_selected_side = leading_over_under === 'over' ? digit > barrier : digit < barrier;
        if (!is_on_selected_side) break;
        over_under_streak++;
    }
    const current_parity_streak = leading_parity === 'even' ? scan.even_streak : scan.odd_streak;
    const mode_bias_pct =
        focus === 'even_odd'
            ? leading_parity === 'even'
                ? even_pct
                : odd_pct
            : leading_over_under === 'over'
              ? over_pct
              : under_pct;
    const selected_side_streak = focus === 'even_odd' ? current_parity_streak : over_under_streak;
    const is_overheated = focus !== 'match_diff' && selected_side_streak >= 3;
    let target_digit_streak = 0;
    for (let index = quotes.length - 1; index >= 0 && lastDigitFromQuote(quotes[index]) === target_digit; index--) {
        target_digit_streak++;
    }
    const scanner_digit = target_digit;
    const scanner_market =
        focus === 'match_diff' && scanner_signal
            ? MARKETS.find(market => market.symbol === scanner_signal.symbol)
            : MARKETS.find(market => market.symbol === symbol);
    const is_scanner_ready = focus === 'match_diff' ? Boolean(scanner_signal) : scan.sample_size >= 100;
    const suggested_prediction =
        focus === 'match_diff'
            ? scanner_signal
                ? `DIGIT ${scanner_signal.gate.digit} · ${scanner_signal.gate.next_tick_pct.toFixed(1)}%`
                : 'WAITING'
            : focus === 'even_odd'
              ? `DIGIT ${target_digit} (${leading_parity.toUpperCase()})`
              : `DIGIT ${target_digit} (${leading_over_under.toUpperCase()} ${barrier})`;
    const can_apply_signal =
        focus === 'match_diff'
            ? scanner_signal !== null && scanner_signal !== undefined
            : scan.sample_size >= 100 && mode_bias_pct >= 55 && !is_overheated;

    const over_under_cards = React.useMemo(() => {
        const cards: TSignalCard[] = [];
        const total = scan.sample_size;
        const counts = scan.counts;
        for (let barrier_value = 0; barrier_value <= 8; barrier_value++) {
            const losing_count = counts.slice(0, barrier_value + 1).reduce((sum, count) => sum + count, 0);
            cards.push(
                makeSignalCard(
                    'OVER',
                    barrier_value,
                    `OVER ${barrier_value}`,
                    losing_count,
                    total,
                    ((barrier_value + 1) / 10) * 100
                )
            );
        }
        for (let barrier_value = 1; barrier_value <= 9; barrier_value++) {
            const losing_count = counts.slice(barrier_value).reduce((sum, count) => sum + count, 0);
            cards.push(
                makeSignalCard(
                    'UNDER',
                    barrier_value,
                    `UNDER ${barrier_value}`,
                    losing_count,
                    total,
                    ((10 - barrier_value) / 10) * 100
                )
            );
        }
        return cards;
    }, [scan.counts, scan.sample_size]);

    React.useEffect(() => {
        over_under_cards.forEach(card => {
            if ((card.type !== 'OVER' && card.type !== 'UNDER') || card.state !== 'danger') return;
            window.dispatchEvent(
                new CustomEvent('marketRiskAlert', {
                    detail: {
                        symbol,
                        barrierType: card.type,
                        barrierValue: card.barrier,
                        riskLevel: 'HIGH',
                        riskPct: Number(card.risk_pct.toFixed(1)),
                    },
                })
            );
        });
    }, [over_under_cards, symbol]);

    const lean =
        focus === 'even_odd'
            ? even_pct === odd_pct
                ? localize('Even and Odd are close in this sample')
                : even_pct > odd_pct
                  ? localize('Even has appeared more in this sample')
                  : localize('Odd has appeared more in this sample')
            : focus === 'over_under'
              ? over_pct === under_pct
                  ? localize('Over and Under are close in this sample')
                  : over_pct > under_pct
                    ? localize('Over {{barrier}} has appeared more in this sample', { barrier })
                    : localize('Under {{barrier}} has appeared more in this sample', { barrier })
              : localize('Matches and Differs are scanning all ten digits');

    const openTrade = () => {
        history.push(`${routes.index}?trade_type=${focus}&symbol=${symbol}`);
    };

    const runBotWithSignal = async (report?: (status: string, is_error?: boolean) => void) => {
        if (is_running_signal) { report?.('Analyser trade is already running.', true); return; }
        if (!client.is_logged_in) {
            report?.('Redirecting to Deriv login…');
            await redirectToLogin(common.current_language);
            return;
        }
        if (!websocket) {
            setSignalRunError('The trading connection is not ready. Reconnect and try again.');
            report?.('Deriv connection is not ready.', true);
            return;
        }
        const use_scanner_signal = focus === 'match_diff' ? scanner_signal : null;
        const parameters = {
            symbol: use_scanner_signal ? use_scanner_signal.symbol : symbol,
            mode: focus,
            digit: use_scanner_signal ? use_scanner_signal.gate.digit : target_digit,
            barrier,
            over_under_direction: focus === 'over_under' ? leading_over_under : undefined,
        } as const;
        setSignalRunError('');
        setIsRunningSignal(true);
        try {
            const { runBotFromAnalyser } = await import('../../../../bot/src/run-from-analyser');
            const stop = runBotFromAnalyser(
                parameters,
                websocket,
                client.currency || 'USD',
                client.loginid || 'guest',
                error_message => {
                    setIsRunningSignal(false);
                    setStopSignalBot(null);
                    if (error_message) setSignalRunError(error_message);
                }
            );
            if (!stop) return;
            setStopSignalBot(() => stop);
            setIsRunningSignal(true);
            report?.('Analyser signal trade started.');
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Could not start the signal bot.';
            setSignalRunError(message);
            report?.(message, true);
        } finally {
            setIsRunningSignal(false);
        }
    };

    React.useEffect(() => {
        const on_trade_command = (event: Event) => {
            const { command, report } = (event as CustomEvent<{ command: string; report?: (status: string, is_error?: boolean) => void }>).detail || {};
            if (command === 'run') { report?.('Preparing the Analyser signal trade…'); void runBotWithSignal(report); }
            else if (stop_signal_bot) { stop_signal_bot(); report?.('Analyser trade stopped.'); }
            else report?.('No Analyser trade is running.', true);
        };
        window.addEventListener('deriv-page-trade-command', on_trade_command);
        return () => window.removeEventListener('deriv-page-trade-command', on_trade_command);
    });

    const openRiskSettings = () => {
        queueBotParameters({
            symbol: scanner_market?.symbol || symbol,
            mode: focus,
            digit: scanner_digit ?? scan.hottest,
            barrier,
            over_under_direction: focus === 'over_under' ? leading_over_under : undefined,
        });
        history.push(routes.bot);
    };

    return (
        <div className='platform-dashboard dt-analyser' data-testid='dt_analyser'>
            {gate_toast && (
                <div key={gate_toast.id} className='dt-analyser__gate-toast' role='status' aria-live='polite'>
                    <strong>Entry gate opened</strong>
                    <span>{gate_toast.message}</span>
                </div>
            )}
            <main className='platform-dashboard__main dt-analyser__content'>
                <header className='dt-analyser__page-heading'>
                    <div className='dt-analyser__title'>
                        <Text as='h1' size='sm' weight='bold'>
                            Digit analyser
                        </Text>
                        <span className='dt-analyser__live-label'>5 LIVE MARKETS</span>
                    </div>
                    <div className='dt-analyser__tools'>
                        <label className='dt-analyser__alert-toggle'>
                            <input
                                type='checkbox'
                                checked={toast_alerts_enabled}
                                onChange={event => {
                                    setToastAlertsEnabled(event.target.checked);
                                    localStorage.setItem('analyser_gate_toasts', String(event.target.checked));
                                }}
                            />
                            Toast alerts
                        </label>
                        <label className='dt-analyser__alert-toggle'>
                            <input
                                type='checkbox'
                                checked={sound_alerts_enabled}
                                onChange={event => {
                                    setSoundAlertsEnabled(event.target.checked);
                                    localStorage.setItem('analyser_gate_sound', String(event.target.checked));
                                }}
                            />
                            Sound
                        </label>
                        <button type='button' onClick={() => setRefreshToken(value => value + 1)}>
                            Refresh
                        </button>
                        <button type='button' onClick={() => setIsAnalysisOpen(true)}>
                            More analysis
                        </button>
                        <button type='button' onClick={() => setIsLoadOpen(true)}>
                            Quick strategies{strategies.length ? ` · ${strategies.length}` : ''}
                        </button>
                    </div>
                </header>

                <section className='dt-analyser__control-strip' aria-label='Analyser controls'>
                    <label className='dt-analyser__market-select' aria-label='Market'>
                        <span>Market</span>
                        <select
                            value={symbol}
                            onChange={event => {
                                setFollowScan(false);
                                setSymbol(event.target.value);
                            }}
                        >
                            {MARKETS.map(market => (
                                <option key={market.symbol} value={market.symbol}>
                                    {market.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div className='dt-analyser__sample-control'>
                        <span>Sample</span>
                        <strong>{scan.sample_size}</strong>
                    </div>
                    <button
                        type='button'
                        role='switch'
                        aria-checked={follow_scan}
                        aria-label='Follow the best qualifying market'
                        className={`dt-analyser__scanner-toggle${follow_scan ? ' is-on' : ''}`}
                        onClick={() => setFollowScan(value => !value)}
                    >
                        <i />
                        {follow_scan ? 'Auto-follow on' : 'Auto-follow off'}
                    </button>
                    <div className='dt-analyser__strategy-control'>
                        <span>Active strategy mode</span>
                        <div className='dt-analyser__focus' aria-label='Strategy type'>
                            {(
                                [
                                    ['match_diff', localize('Matches/Differs')],
                                    ['even_odd', localize('Even/Odd')],
                                    ['over_under', localize('Over/Under')],
                                ] as const
                            ).map(([id, label]) => (
                                <button
                                    key={id}
                                    type='button'
                                    className={classNames({ 'dt-analyser__focus--active': focus === id })}
                                    onClick={() => setFocus(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                    {focus === 'over_under' && (
                        <label className='dt-analyser__barrier-select'>
                            <span>Barrier</span>
                            <select value={barrier} onChange={event => setBarrier(Number(event.target.value))}>
                                {Array.from({ length: 9 }, (_, index) => index + 1).map(value => (
                                    <option key={value} value={value}>
                                        {value}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <div className='dt-analyser__quick-stats'>
                        <span>
                            Latest <strong>{scan.latest}</strong>
                        </span>
                        <span>
                            Hottest <strong>{scan.hottest}</strong>
                        </span>
                        <span>
                            Coldest <strong>{scan.coldest}</strong>
                        </span>
                    </div>
                </section>

                {error && (
                    <Text size='xs' className='dt-analyser__error'>
                        {error}
                    </Text>
                )}

                <div className='dt-analyser__screen-layout'>
                    <section className='dt-analyser__panel dt-analyser__metrics-panel'>
                        <div className='dt-analyser__section-heading'>
                            <h2>LIVE DISTRIBUTION &amp; METRICS</h2>
                            <span>
                                {scan.sample_size}/100 ticks · {selected_market_name}
                            </span>
                        </div>
                        <div className='dt-analyser__metrics-grid'>
                            <section className='dt-analyser__visual-panel'>
                                <div className='dt-analyser__section-heading'>
                                    <h3>LIVE DISTRIBUTION</h3>
                                    <span>{is_loading ? 'Updating' : 'Live'}</span>
                                </div>
                                {is_loading && !scan.sample_size ? (
                                    <Text size='xs'>Loading ticks…</Text>
                                ) : (
                                    <div className='dt-analyser__chart-radar'>
                                        <div className='dt-analyser__chart-wrap'>
                                            <div className='dt-analyser__digits'>
                                                {scan.counts.map((count, digit) => (
                                                    <div key={digit} className='dt-analyser__digit'>
                                                        <span
                                                            className={`dt-analyser__bar${digit === scan.hottest ? ' dt-analyser__bar--hot' : ''}`}
                                                            style={{ height: `${Math.max(12, (count / max_count) * 190)}px` }}
                                                        />
                                                        <b>{digit}</b>
                                                        <small>{pct(count, scan.sample_size).toFixed(0)}%</small>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <DigitRadar
                                            counts={scan.counts}
                                            sample_size={scan.sample_size}
                                            entry_gate={selected_gate}
                                            focus={focus}
                                            barrier={barrier}
                                            target_digit={target_digit}
                                        />
                                    </div>
                                )}
                            </section>

                            <section className='dt-analyser__matrix-panel'>
                                <div className='dt-analyser__section-heading'>
                                    <div>
                                        <h3>DIGIT PREDICTIONS MATRIX</h3>
                                        <p>{selected_market_name}</p>
                                    </div>
                                    <span>{scan.sample_size}/100</span>
                                </div>
                                {focus === 'even_odd' ? (
                                    <div className='dt-analyser__matrix-summary dt-analyser__matrix-summary--parity'>
                                        <span>EVEN <strong>{even_pct.toFixed(1)}%</strong></span>
                                        <span>ODD <strong>{odd_pct.toFixed(1)}%</strong></span>
                                        <b>
                                            {leading_parity.toUpperCase()} · {current_parity_streak}x current streak
                                        </b>
                                    </div>
                                ) : focus === 'over_under' ? (
                                    <div className='dt-analyser__matrix-summary dt-analyser__matrix-summary--over-under'>
                                        <span>OVER {barrier} <strong>{over_pct.toFixed(1)}%</strong></span>
                                        <span>UNDER {barrier} <strong>{under_pct.toFixed(1)}%</strong></span>
                                        <span>AT {barrier} <strong>{pct(scan.counts[barrier], scan.sample_size).toFixed(1)}%</strong></span>
                                        <b>
                                            {leading_over_under.toUpperCase()} · {over_under_streak}x current streak
                                        </b>
                                    </div>
                                ) : (
                                    <div className='dt-analyser__matrix-summary'>
                                        <span>MATCHES <strong>{pct(scan.matches, scan.sample_size).toFixed(1)}%</strong></span>
                                        <span>DIFFERS <strong>{pct(scan.sample_size - scan.matches, scan.sample_size).toFixed(1)}%</strong></span>
                                        <b>{selected_gate?.passed ? `DIGIT ${selected_gate.digit} ENTRY SIGNAL` : 'SCANNING DIGITS'}</b>
                                    </div>
                                )}
                                <div className={`dt-analyser__digit-matrix dt-analyser__digit-matrix--${focus}`}>
                                    {scan.counts.map((count, digit) => {
                                        const frequency = pct(count, scan.sample_size);
                                        const digit_gate = getEntryGate(quotes, digit);
                                        const entry = digit_gate?.passed === true;
                                        const is_even = digit % 2 === 0;
                                        const is_barrier = focus === 'over_under' && digit === barrier;
                                        let digit_run = 0;
                                        for (
                                            let index = quotes.length - 1;
                                            index >= 0 && lastDigitFromQuote(quotes[index]) === digit;
                                            index--
                                        ) {
                                            digit_run++;
                                        }
                                        const classification =
                                            focus === 'even_odd'
                                                ? is_even
                                                    ? 'EVEN'
                                                    : 'ODD'
                                                : focus === 'over_under'
                                                  ? is_barrier
                                                      ? `AT ${barrier}`
                                                      : digit > barrier
                                                        ? `OVER ${barrier}`
                                                        : `UNDER ${barrier}`
                                                  : entry
                                                    ? 'ENTRY SIGNAL'
                                                    : 'WATCH';
                                        const parity_bias =
                                            focus === 'even_odd' &&
                                            scan.sample_size >= 100 &&
                                            Math.max(even_pct, odd_pct) >= 55 &&
                                            (leading_parity === 'even' ? is_even : !is_even);
                                        const directional_bias =
                                            focus === 'over_under' &&
                                            !is_barrier &&
                                            scan.sample_size >= 100 &&
                                            (leading_over_under === 'over' ? digit > barrier : digit < barrier) &&
                                            Math.max(over_pct, under_pct) >= 55;
                                        const badge =
                                            focus === 'even_odd'
                                                ? parity_bias && is_overheated
                                                    ? 'OVERHEATED'
                                                    : parity_bias
                                                    ? `${leading_parity.toUpperCase()} BIAS`
                                                    : scan.sample_size >= 100
                                                      ? 'NEUTRAL'
                                                      : classification
                                                : focus === 'over_under'
                                                  ? directional_bias && is_overheated
                                                      ? 'OVERHEATED'
                                                      : directional_bias
                                                      ? `${classification} BIAS`
                                                      : classification
                                                  : classification;
                                        const active_digit = digit === target_digit && can_apply_signal;
                                        return (
                                            <article
                                                key={digit}
                                                className={classNames('dt-analyser__matrix-card', {
                                                    'dt-analyser__matrix-card--entry': active_digit,
                                                    'dt-analyser__matrix-card--even': focus === 'even_odd' && is_even,
                                                    'dt-analyser__matrix-card--odd': focus === 'even_odd' && !is_even,
                                                    'dt-analyser__matrix-card--over': focus === 'over_under' && digit > barrier,
                                                    'dt-analyser__matrix-card--under': focus === 'over_under' && digit < barrier,
                                                    'dt-analyser__matrix-card--barrier': is_barrier,
                                                    'dt-analyser__matrix-card--overheated':
                                                        (parity_bias || directional_bias) && is_overheated,
                                                })}
                                            >
                                                <div className='dt-analyser__matrix-card-head'>
                                                    <strong>DIGIT {digit}</strong>
                                                    <span>{badge}</span>
                                                </div>
                                                {focus === 'match_diff' ? (
                                                    <>
                                                        <div><span>Matches</span><strong>{frequency.toFixed(1)}%</strong></div>
                                                        <div><span>Differs</span><strong>{(100 - frequency).toFixed(1)}%</strong></div>
                                                    </>
                                                ) : focus === 'even_odd' ? (
                                                    <>
                                                        <div><span>Digit frequency</span><strong>{frequency.toFixed(1)}%</strong></div>
                                                        <div><span>Count / digit run</span><strong>{count} / {digit_run < 0 ? 0 : digit_run}</strong></div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div><span>{classification}</span><strong>{frequency.toFixed(1)}%</strong></div>
                                                        <div><span>Digit count</span><strong>{count}</strong></div>
                                                    </>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            </section>
                        </div>
                    </section>

                    <aside className='dt-analyser__control-rail' aria-label='Scanner and trade controls'>
                        <section className='dt-analyser__rail-card dt-analyser__scanner-card' aria-live='polite'>
                            <div className='dt-analyser__rail-heading'>
                                <h2>ALGORITHMIC SCANNER &amp; CONTROL</h2>
                                <span className={is_scanner_ready ? 'is-ready' : ''}>
                                    {focus === 'match_diff'
                                        ? is_scanner_ready
                                            ? 'AUTO-SCANNER READY'
                                            : 'SCANNING MARKETS'
                                        : is_scanner_ready
                                          ? 'SAMPLE READY'
                                          : 'COLLECTING SAMPLE'}
                                </span>
                            </div>
                            <div className='dt-analyser__prediction-callout'>
                                <small>SUGGESTED PREDICTION</small>
                                <strong>{suggested_prediction}</strong>
                                <span>
                                    {focus === 'match_diff'
                                        ? scanner_signal
                                            ? `${scanner_signal.market_name} · Matches`
                                            : 'No market currently meets every entry gate'
                                        : `${scanner_market?.name || selected_market_name} · ${focus === 'even_odd' ? 'Even/Odd' : 'Over/Under'}`}
                                </span>
                                {focus === 'match_diff' && scanner_signal && (
                                    <b>
                                        {scanner_signal.gate.next_tick_pct.toFixed(1)}% <small>NEXT-TICK PROBABILITY</small>
                                        <small> · {scanner_signal.gate.transition_samples} SAMPLES</small>
                                    </b>
                                )}
                            </div>
                            {focus === 'match_diff' ? (
                                <ul className='dt-analyser__gate-list'>
                                    <li className={scanner_signal && scanner_signal.gate.long_pct >= 18 ? 'is-passed' : ''}>
                                        <i />100-tick match frequency ≥ 18%
                                    </li>
                                    <li className={scanner_signal && scanner_signal.gate.absence_gap >= 3 ? 'is-passed' : ''}>
                                        <i />3–6 tick absence gap
                                    </li>
                                    <li className={scanner_signal?.gate.long_ranked_first && scanner_signal?.gate.short_ranked_first ? 'is-passed' : ''}>
                                        <i />25 / 100-tick rank confirmation
                                    </li>
                                    <li className={scanner_signal?.gate.has_predictive_edge && scanner_signal.gate.transition_samples >= 5 ? 'is-passed' : ''}>
                                        <i />Next-tick probability ≥ 14.5%, above baseline (5+ transitions)
                                    </li>
                                </ul>
                            ) : focus === 'even_odd' ? (
                                <ul className='dt-analyser__gate-list'>
                                    <li className={scan.sample_size >= 100 && mode_bias_pct >= 55 ? 'is-passed' : ''}>
                                        <i />{even_pct.toFixed(1)}% Even / {odd_pct.toFixed(1)}% Odd
                                    </li>
                                    <li className={current_parity_streak >= 3 ? 'is-blocked' : current_parity_streak > 0 ? 'is-passed' : ''}>
                                        <i />{current_parity_streak >= 3 ? 'COOLDOWN' : `${leading_parity.toUpperCase()} streak`} · {current_parity_streak} ticks
                                    </li>
                                    <li className={target_digit_streak >= 2 ? 'is-passed' : ''}>
                                        <i />Digit {target_digit} run · {target_digit_streak} ticks
                                    </li>
                                </ul>
                            ) : (
                                <ul className='dt-analyser__gate-list'>
                                    <li className={scan.sample_size >= 100 && mode_bias_pct >= 55 ? 'is-passed' : ''}>
                                        <i />{over_pct.toFixed(1)}% Over {barrier} / {under_pct.toFixed(1)}% Under
                                    </li>
                                    <li className={over_under_streak >= 3 ? 'is-blocked' : over_under_streak > 0 ? 'is-passed' : ''}>
                                        <i />{over_under_streak >= 3 ? 'COOLDOWN' : `${leading_over_under.toUpperCase()} streak`} · {over_under_streak} ticks
                                    </li>
                                    <li className={scan.counts[target_digit] > 0 ? 'is-passed' : ''}>
                                        <i />Digit {target_digit} · {pct(scan.counts[target_digit], scan.sample_size).toFixed(1)}% of sample
                                    </li>
                                </ul>
                            )}
                            <Button
                                primary
                                onClick={runBotWithSignal}
                                disabled={!can_apply_signal || is_running_signal}
                            >
                                <Localize
                                    i18n_default_text={
                                        is_overheated
                                            ? 'Cooldown · Wait for Reset'
                                            : is_running_signal
                                              ? 'Starting Bot…'
                                              : 'Apply & Run Bot'
                                    }
                                />
                            </Button>
                            {is_running_signal && stop_signal_bot && (
                                <Button secondary onClick={stop_signal_bot}>
                                    <Localize i18n_default_text='Stop Bot' />
                                </Button>
                            )}
                            {(signal_run_error || is_running_signal) && (
                                <p className={`dt-analyser__bot-status${signal_run_error ? ' is-error' : ''}`} role='status'>
                                    {signal_run_error || 'Bot is running on the selected Deriv account.'}
                                </p>
                            )}
                            <Button secondary onClick={openRiskSettings}>
                                <Localize i18n_default_text='Customize Risk' />
                            </Button>
                            <Button secondary onClick={openTrade}>
                                <Localize i18n_default_text='Place Manual Trade' />
                            </Button>
                        </section>

                        <section className='dt-analyser__rail-card dt-analyser__risk-card'>
                            <div className='dt-analyser__rail-heading'>
                                <h2>EXECUTION &amp; RISK PREVIEW</h2>
                            </div>
                            <dl>
                                <div>
                                    <dt>Mode</dt>
                                    <dd>{focus === 'match_diff' ? 'Matches' : focus === 'over_under' ? `Over/Under ${barrier}` : 'Even/Odd'}</dd>
                                </div>
                                <div>
                                    <dt>Target</dt>
                                    <dd>
                                        {focus === 'match_diff'
                                            ? scanner_signal
                                                ? `Digit ${scanner_signal.gate.digit}`
                                                : '—'
                                            : focus === 'even_odd'
                                              ? `${leading_parity.toUpperCase()} · digit ${target_digit}`
                                              : `${leading_over_under.toUpperCase()} ${barrier} · digit ${target_digit}`}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Max loss streak</dt>
                                    <dd>5 trades</dd>
                                </div>
                                <div>
                                    <dt>Stake / loss limit</dt>
                                    <dd>Set in Bot Builder</dd>
                                </div>
                            </dl>
                        </section>
                    </aside>
                </div>

            </main>

            {is_analysis_open && (
                <div className='dt-analyser__modal-backdrop' onClick={() => setIsAnalysisOpen(false)} role='presentation'>
                    <section
                        className='dt-analyser__analysis-modal'
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='dt-analyser-analysis-title'
                        onClick={event => event.stopPropagation()}
                    >
                        <header className='dt-analyser__analysis-header'>
                            <div>
                                <h2 id='dt-analyser-analysis-title'>More analysis</h2>
                                <p>{selected_market_name} · {scan.sample_size}/100 recent ticks</p>
                            </div>
                            <button type='button' onClick={() => setIsAnalysisOpen(false)} aria-label='Close analysis'>
                                ×
                            </button>
                        </header>
                        <div className='dt-analyser__analysis-content'>
                            <section className='dt-analyser__forecast' aria-live='polite'>
                                <div className='dt-analyser__forecast-heading'>
                                    <div>
                                        <h3>Next-tick probability</h3>
                                        <p>Calculated from prior transitions; walk-forward results below show how it has performed.</p>
                                    </div>
                                    <span>{next_digit_forecast?.transitionSamples || 0} transitions</span>
                                </div>
                                {next_digit_forecast ? (
                                    <>
                                        <div className='dt-analyser__estimate-line'>
                                            <span>Highest next-digit probability</span>
                                            <strong>{next_digit_forecast.digit}</strong>
                                            <span>
                                                {possible_next_digits[0]
                                                    ? `${(possible_next_digits[0].probability * 100).toFixed(1)}%`
                                                    : '—'}
                                            </span>
                                        </div>
                                        <div className='dt-analyser__forecast-digits'>
                                            {possible_next_digits.map(({ digit, probability }) => (
                                                <span key={digit}>
                                                    Digit {digit} <strong>{(probability * 100).toFixed(1)}%</strong>
                                                </span>
                                            ))}
                                        </div>
                                        <div className='dt-analyser__forecast-score'>
                                            <span>Walk-forward accuracy ({walk_forward.matches.observations} forecasts)</span>
                                            <strong>{(walk_forward.matches.modelAccuracy * 100).toFixed(1)}%</strong>
                                            <span>
                                                Common-digit baseline {(walk_forward.matches.baselineAccuracy * 100).toFixed(1)}% · Uniform chance 10%
                                            </span>
                                        </div>
                                    </>
                                ) : (
                                    <p className='dt-analyser__note'>Collecting ticks to calculate next-digit probabilities.</p>
                                )}
                            </section>
                            <section className='dt-analyser__analysis-detail'>
                                <h3>Sample and signal checks</h3>
                                <p>{lean}</p>
                                <strong>
                                    {scan.sample_size < 100
                                        ? 'Collecting a full 100-tick sample'
                                        : selected_gate?.passed
                                          ? `Entry gates passed for digit ${selected_gate.digit}`
                                          : 'Entry gates not passed'}
                                </strong>
                                {selected_gate && (
                                    <div className='dt-analyser__gate-details'>
                                        <span>100-tick frequency: {selected_gate.long_pct.toFixed(1)}% (minimum 18%)</span>
                                        <span>25-tick frequency: {selected_gate.short_pct.toFixed(1)}% (minimum 12%)</span>
                                        <span>100-tick leader: {selected_gate.long_ranked_first ? 'Yes' : 'No'}</span>
                                        <span>25-tick leader: {selected_gate.short_ranked_first ? 'Yes' : 'No'}</span>
                                        <span>Absent for {selected_gate.absence_gap} ticks (required: 3–6)</span>
                                    </div>
                                )}
                            </section>
                        </div>
                    </section>
                </div>
            )}

            <LoadStrategyModal
                is_open={is_load_open}
                onClose={() => {
                    setIsLoadOpen(false);
                    setStrategies(getSavedStrategies());
                }}
                onLoaded={() => history.push(routes.bot)}
            />
        </div>
    );
});

export default Analyser;
