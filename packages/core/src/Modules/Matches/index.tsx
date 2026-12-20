import React from 'react';

import { redirectToLogin, routes, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';

import { useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';
import useAIDigitScan, { TSampleSize } from '../Analyser/use-ai-digit-scan';
import { lastDigitFromQuote } from '../Analyser/digit-scan';

import './matches.scss';

const MARKETS = [
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ15V', name: 'Volatility 15 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ30V', name: 'Volatility 30 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ90V', name: 'Volatility 90 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
    { symbol: '1HZ150V', name: 'Volatility 150 (1s)' },
    { symbol: '1HZ200V', name: 'Volatility 200 (1s)' },
    { symbol: '1HZ250V', name: 'Volatility 250 (1s)' },
    { symbol: '1HZ300V', name: 'Volatility 300 (1s)' },
];

const SAMPLE_SIZES: TSampleSize[] = [100, 500, 1000, 5000];
const SCAN_MARKETS = MARKETS.filter(market => ['R_10', 'R_25', 'R_50', 'R_75', 'R_100', '1HZ10V', '1HZ25V', '1HZ50V', '1HZ75V', '1HZ100V'].includes(market.symbol));
type TDigitStake = Record<number, number>;
type TMarketScanResult = { symbol: string; name: string; digit: number; frequency: number; confidence: string; action: string; sample_size: number };

const MatchesView = ({
    symbol,
    sampleSize,
    onMarketChange,
    onSampleSizeChange,
    onRefresh,
}: {
    symbol: string;
    sampleSize: TSampleSize;
    onMarketChange: (value: string) => void;
    onSampleSizeChange: (value: TSampleSize) => void;
    onRefresh: () => void;
}) => {
    const websocket = useWS();
    const { client, common } = useStore();
    const { formatAmount } = useDisplayMoney();
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);
    const [active_tab, setActiveTab] = React.useState<'matches' | 'confidence'>('matches');
    const [trade_mode, setTradeMode] = React.useState<'most' | 'least' | 'opposite_entry'>('most');
    const [alternating, setAlternating] = React.useState(false);
    const [entry_enabled, setEntryEnabled] = React.useState(true);
    const [entry_length, setEntryLength] = React.useState(5);
    const [entry_condition, setEntryCondition] = React.useState<'all_most' | 'all_least' | 'all_either'>('all_most');
    const [minimum_frequency, setMinimumFrequency] = React.useState(0);
    const [use_default_stake, setUseDefaultStake] = React.useState(true);
    const [default_stake, setDefaultStake] = React.useState(0.5);
    const [take_profit, setTakeProfit] = React.useState(5);
    const [stop_loss, setStopLoss] = React.useState(10);
    const [selected_digits, setSelectedDigits] = React.useState<number[]>([]);
    const [digit_stakes, setDigitStakes] = React.useState<TDigitStake>({});
    const [launch_message, setLaunchMessage] = React.useState('');
    const [market_scan_result, setMarketScanResult] = React.useState<TMarketScanResult | null>(null);
    const [is_scanning_markets, setIsScanningMarkets] = React.useState(false);
    const [scan_status, setScanStatus] = React.useState('');
    const [share_link, setShareLink] = React.useState('');
    const [share_copied, setShareCopied] = React.useState(false);
    const [active_run, setActiveRun] = React.useState<'once' | 'auto' | null>(null);
    const [stop_run, setStopRun] = React.useState<(() => void) | null>(null);
    const has_initialized_digit_selection = React.useRef(false);

    const counts = Array.isArray(scan.counts) ? scan.counts : Array.from({ length: 10 }, () => 0);
    const ranked = counts.map((count, digit) => ({ count, digit })).sort((a, b) => b.count - a.count || a.digit - b.digit);
    const most_ranked = [...ranked].slice(0, 5).map(item => item.digit);
    const least_ranked = ranked.slice(-5).map(item => item.digit);
    const most_counts = ranked.slice(0, 5).map(({ count }) => count);
    const least_counts = ranked.slice(-5).map(({ count }) => count);
    const most_min = Math.min(...most_counts);
    const most_max = Math.max(...most_counts);
    const least_min = Math.min(...least_counts);
    const least_max = Math.max(...least_counts);
    const digits = quotes.map(quote => {
        const text = Number(quote).toFixed(quote_precision ?? 2).replace('.', '');
        return Number(text.slice(-1));
    });
    const recent_entry = digits.slice(-entry_length);
    const enough_entry_ticks = recent_entry.length === entry_length;
    const entry_most_passed = enough_entry_ticks && recent_entry.every(digit => most_ranked.includes(digit));
    const entry_least_passed = enough_entry_ticks && recent_entry.every(digit => least_ranked.includes(digit));
    const entry_passed = !entry_enabled || (entry_condition === 'all_most' ? entry_most_passed : entry_condition === 'all_least' ? entry_least_passed : entry_most_passed || entry_least_passed);
    const entry_trigger_side = entry_most_passed ? 'most' : entry_least_passed ? 'least' : null;
    const recommended = trade_mode === 'opposite_entry'
        ? entry_trigger_side === 'most' ? least_ranked : entry_trigger_side === 'least' ? most_ranked : entry_condition === 'all_most' ? least_ranked : most_ranked
        : trade_mode === 'least' ? least_ranked : most_ranked;
    const active_digits = selected_digits.length;
    const total_stake = selected_digits.reduce((sum, digit) => sum + (use_default_stake ? default_stake : digit_stakes[digit] || 0), 0);
    const most_selected = selected_digits.filter(digit => most_ranked.includes(digit));
    const least_selected = selected_digits.filter(digit => least_ranked.includes(digit));
    const frequency_qualified_digits = selected_digits.filter(digit => scan.sample_size > 0 && counts[digit] / scan.sample_size * 100 >= minimum_frequency);
    const frequency_filter_passed = minimum_frequency === 0 || (frequency_qualified_digits.length > 0 && frequency_qualified_digits.length === selected_digits.length);
    const alternating_ready = !alternating || (most_selected.length > 0 && least_selected.length > 0);
    const trade_pool_ready = alternating
        ? alternating_ready
        : trade_mode === 'most'
          ? most_selected.length > 0
          : trade_mode === 'least'
            ? least_selected.length > 0
            : entry_condition === 'all_most'
              ? least_selected.length > 0
              : entry_condition === 'all_least'
                ? most_selected.length > 0
                : most_selected.length > 0 && least_selected.length > 0;

    React.useEffect(() => {
        if (scan.sample_size > 0 && !has_initialized_digit_selection.current) {
            has_initialized_digit_selection.current = true;
            setSelectedDigits(most_ranked);
        }
    }, [scan.sample_size, most_ranked]);

    const get_digits_for_trade = (
        mode: typeof trade_mode,
        condition: typeof entry_condition,
        use_alternating: boolean
    ) => {
        if (use_alternating || (mode === 'opposite_entry' && condition === 'all_either')) {
            return [...most_ranked, ...least_ranked].sort((a, b) => a - b);
        }
        if (mode === 'least' || (mode === 'opposite_entry' && condition === 'all_most')) return least_ranked;
        return most_ranked;
    };

    const toggle_digit = (digit: number) => setSelectedDigits(current => current.includes(digit) ? current.filter(item => item !== digit) : [...current, digit].sort());
    const choose_side = (side: 'most' | 'least') => {
        setTradeMode(side);
        setSelectedDigits(get_digits_for_trade(side, entry_condition, alternating));
    };
    const configure_bot = async (single_trade = false, report?: (status: string, is_error?: boolean) => void) => {
        if (!selected_digits.length) {
            setLaunchMessage('Select at least one digit to configure a bot.');
            report?.('Select at least one digit before running.', true);
            return;
        }
        if (!trade_pool_ready) {
            setLaunchMessage(alternating || entry_condition === 'all_either'
                ? 'Select at least one digit from both the most and least groups for this mode.'
                : `Select at least one digit from the ${trade_mode === 'opposite_entry' ? (entry_condition === 'all_most' ? 'least' : 'most') : trade_mode} appearing group.`);
            report?.('Choose the required digits before running.', true);
            return;
        }
        const first_digit = selected_digits[0];
        const stakes: TDigitStake = {};
        Array.from({ length: 10 }, (_, digit) => {
            stakes[digit] = use_default_stake ? default_stake : digit_stakes[digit] || default_stake;
        });
        if (!client.is_logged_in) {
            report?.('Redirecting to Deriv login…');
            await redirectToLogin(common.current_language);
            return;
        }
        if (!websocket) {
            setLaunchMessage('The Deriv connection is not ready. Reconnect and try again.');
            report?.('Deriv connection is not ready.', true);
            return;
        }
        if (active_run) { report?.('A Matches run is already active.', true); return; }
        setLaunchMessage(single_trade ? 'Starting one Matches contract…' : 'Starting Matches auto trading…');
        setActiveRun(single_trade ? 'once' : 'auto');
        try {
            const { runBotFromAnalyser } = await import('../../../../bot/src/run-from-analyser');
            const stop = runBotFromAnalyser({
                symbol,
                mode: 'match_diff',
                digit: first_digit,
                barrier: first_digit,
                amount: stakes[first_digit],
                matches: {
                    digits: selected_digits,
                    most_digits: most_ranked,
                    least_digits: least_ranked,
                    digit_stakes: stakes,
                    alternating,
                    entry_enabled,
                    entry_length,
                    entry_condition,
                    entry_digits: entry_condition === 'all_least' ? least_ranked : most_ranked,
                    trade_mode,
                    single_trade,
                    take_profit,
                    stop_loss,
                },
            }, websocket, client.currency || 'USD', client.loginid || 'guest', error_message => {
                setActiveRun(null);
                setStopRun(null);
                setLaunchMessage(error_message || (single_trade ? 'Matches trade completed.' : 'Matches auto trading stopped.'));
            });
            if (!stop) {
                setActiveRun(null);
                setLaunchMessage('Live run was not started.');
                report?.('Live Matches trade was not started.', true);
                return;
            }
            setStopRun(() => stop);
            report?.(single_trade ? 'Matches trade submitted to Deriv.' : 'Matches auto trading started.');
        } catch (error) {
            setActiveRun(null);
            setStopRun(null);
            setLaunchMessage(error instanceof Error ? error.message : 'Could not start Matches trading.');
            report?.(error instanceof Error ? error.message : 'Could not start Matches trading.', true);
        }
    };

    const stop_auto_trading = () => {
        stop_run?.();
        setLaunchMessage('Stop requested. The current contract will continue to be monitored until settlement.');
    };

    React.useEffect(() => {
        const on_trade_command = (event: Event) => {
            const { command, report } = (event as CustomEvent<{ command: string; report?: (status: string, is_error?: boolean) => void }>).detail || {};
            if (command === 'stop') {
                if (active_run) {
                    stop_auto_trading();
                    report?.('Stop requested. Current contract will settle.');
                } else report?.('No Matches trade is running.', true);
                return;
            }
            report?.('Preparing the selected Matches trade…');
            void configure_bot(true, report);
        };
        window.addEventListener('deriv-page-trade-command', on_trade_command);
        return () => window.removeEventListener('deriv-page-trade-command', on_trade_command);
    });

    const scan_all_markets = async () => {
        if (!websocket) {
            setScanStatus('The Deriv connection is not ready. Reconnect and try again.');
            return;
        }
        const request_history = (websocket as typeof websocket & { getTicksHistory?: (request: Record<string, unknown>) => Promise<unknown>; send?: (request: Record<string, unknown>) => Promise<unknown> }).getTicksHistory ??
            (websocket as typeof websocket & { send?: (request: Record<string, unknown>) => Promise<unknown> }).send;
        if (!request_history) {
            setScanStatus('Market tick history is unavailable on this connection.');
            return;
        }

        setIsScanningMarkets(true);
        setMarketScanResult(null);
        setShareLink('');
        setShareCopied(false);
        setScanStatus(`Scanning ${SCAN_MARKETS.length} markets · 1,000 ticks each…`);
        try {
            const results = await Promise.all(SCAN_MARKETS.map(async market => {
                try {
                    const response = await request_history.call(websocket, {
                        ticks_history: market.symbol,
                        adjust_start_time: 1,
                        count: 1000,
                        end: 'latest',
                        style: 'ticks',
                    }) as { history?: { prices?: Array<string | number> }; pip_size?: number; error?: { message?: string } };
                    if (response.error?.message) return null;
                    const prices = response.history?.prices ?? [];
                    if (prices.length < 1000) return null;
                    const sample = prices.slice(-1000);
                    const precision = response.pip_size ?? Math.max(0, ...sample.map(price => String(price).split('.')[1]?.length ?? 0));
                    const counts_by_digit = Array.from({ length: 10 }, () => 0);
                    sample.forEach(price => { counts_by_digit[lastDigitFromQuote(Number(price), precision)] += 1; });
                    const digit = counts_by_digit.reduce((best, count, index) => count > counts_by_digit[best] ? index : best, 0);
                    const frequency = counts_by_digit[digit] / sample.length * 100;
                    const band = frequency < 10
                        ? { confidence: 'Below 50%', action: 'Do not trade' }
                        : frequency < 12.1
                          ? { confidence: '50%–69%', action: 'Caution' }
                          : frequency <= 14
                            ? { confidence: '70%–84%', action: 'Optimal zone' }
                            : { confidence: '85%+', action: 'High signal' };
                    return { symbol: market.symbol, name: market.name, digit, frequency, sample_size: sample.length, ...band };
                } catch {
                    return null;
                }
            }));
            const candidates = results.filter((candidate): candidate is TMarketScanResult => candidate !== null);
            if (!candidates.length) throw new Error('No markets returned a complete 1,000-tick sample. Try scanning again.');
            const best = candidates.reduce((current, candidate) => candidate.frequency > current.frequency ? candidate : current);
            setMarketScanResult(best);
            setScanStatus(`Scanned ${candidates.length} of ${SCAN_MARKETS.length} markets · 1,000 ticks each.`);
        } catch (scan_error) {
            setScanStatus(scan_error instanceof Error ? scan_error.message : 'Market scan failed. Try again.');
        } finally {
            setIsScanningMarkets(false);
        }
    };

    const create_bot_builder_link = () => {
        if (!market_scan_result) return;
        const url = new URL(routes.bot, window.location.origin);
        url.searchParams.set('scan_market', market_scan_result.symbol);
        url.searchParams.set('scan_digit', String(market_scan_result.digit));
        url.searchParams.set('scan_stake', String(default_stake));
        setShareLink(url.toString());
        setShareCopied(false);
    };

    const copy_bot_builder_link = async () => {
        if (!share_link) return;
        try {
            await navigator.clipboard.writeText(share_link);
            setShareCopied(true);
        } catch {
            setShareCopied(false);
            setScanStatus('Copy is unavailable here. Select and copy the Bot Builder link below.');
        }
    };

    return (
        <main className='matches-page'>
            <h1>♛ Matches</h1>
            <section className='matches-page__controls' aria-label='Matches controls'>
                <label><span>Market</span><select value={symbol} onChange={event => onMarketChange(event.target.value)} aria-label='Market'>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}</select></label>
                <button className='matches-page__refresh' type='button' onClick={onRefresh} aria-label='Refresh ticks'>↻</button>
                <label><span>Ticks</span><select value={sampleSize} onChange={event => onSampleSizeChange(Number(event.target.value) as TSampleSize)} aria-label='Tick sample size'>{SAMPLE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
                <output className='matches-page__latest-digit' aria-label='Latest last digit' title='Latest last digit'>{scan.sample_size ? scan.latest : '—'}</output>
                <button className='matches-page__scan-button' type='button' onClick={() => void scan_all_markets()} disabled={is_scanning_markets}>{is_scanning_markets ? 'Scanning…' : 'Scan All Volatilities'}</button>
                <span className='matches-page__status' role='status'>{is_loading ? 'Loading…' : error || (connection_status === 'connected' ? 'Live' : 'Disconnected')}</span>
            </section>

            {(scan_status || market_scan_result) && <section className='matches-page__scan-result' aria-live='polite'>
                <div className='matches-page__scan-result-head'><h2>Market Scan</h2><span>{scan_status}</span></div>
                {market_scan_result && <>
                    <div className='matches-page__scan-result-grid'>
                        <div><small>Market</small><strong>{market_scan_result.name}</strong></div>
                        <div><small>Predicted digit</small><strong>{market_scan_result.digit}</strong></div>
                        <div><small>Frequency / confidence</small><strong>{market_scan_result.frequency.toFixed(2)}% / {market_scan_result.confidence}</strong></div>
                        <div><small>Suggested stake</small><strong>{formatAmount(default_stake, client.currency || 'USD')}</strong></div>
                        <div><small>Action</small><strong>{market_scan_result.action} · Ready for Bot Builder</strong></div>
                    </div>
                    <div className='matches-page__scan-actions'>
                        <button type='button' onClick={create_bot_builder_link}>Create Bot Builder Link</button>
                        {share_link && <><input aria-label='Bot Builder setup link' readOnly value={share_link} onFocus={event => event.currentTarget.select()} /><button type='button' onClick={() => void copy_bot_builder_link()}>{share_copied ? 'Copied' : 'Copy Link'}</button></>}
                    </div>
                </>}
            </section>}

            <div className='matches-page__tabs' role='tablist' aria-label='Matches views'>
                <button id='matches-tab' type='button' role='tab' aria-selected={active_tab === 'matches'} aria-controls='matches-panel' onClick={() => setActiveTab('matches')}>Matches</button>
                <button id='confidence-tab' type='button' role='tab' aria-selected={active_tab === 'confidence'} aria-controls='confidence-panel' onClick={() => setActiveTab('confidence')}>Confidence</button>
            </div>

            {active_tab === 'matches' ? <div id='matches-panel' role='tabpanel' aria-labelledby='matches-tab'>

            <section className='matches-page__chart' aria-label='Last digit frequency'>
                {ranked.map(({ digit, count }, index) => {
                    const percent = scan.sample_size ? count / scan.sample_size * 100 : 0;
                    // Match the reference chart: common digits grow with frequency,
                    // while the rare group is inverted so its rarest digit stands tallest.
                    const is_common = index < 5;
                    const group_min = is_common ? most_min : least_min;
                    const group_max = is_common ? most_max : least_max;
                    const relative_frequency = group_max === group_min
                        ? 1
                        : is_common
                          ? (count - group_min) / (group_max - group_min)
                          : (group_max - count) / (group_max - group_min);
                    const bar_height = 35 + relative_frequency * 65;
                    return <div className={`matches-page__bar ${index < 5 ? 'matches-page__bar--common' : 'matches-page__bar--rare'}`} key={digit} style={{ '--bar-height': `${bar_height}%` } as React.CSSProperties}><span className='matches-page__percent'>{percent.toFixed(2)}%</span><div style={{ height: `${bar_height}%` }}><b>{digit}</b></div></div>;
                })}
                {is_loading && <div className='matches-page__loading'>Loading tick data…</div>}
            </section>
            <section className='matches-page__recent-ticks' aria-label='Recent last digits'>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} className={digit % 2 ? 'is-odd' : 'is-even'}>{digit}</span>)}</section>
            <section className='matches-page__legend'><button type='button' aria-pressed={trade_mode === 'most'} onClick={() => choose_side('most')}>Match most appearing digits</button><button type='button' aria-pressed={trade_mode === 'least'} onClick={() => choose_side('least')}>Match least appearing digits</button></section>

            <section className='matches-page__builder' aria-labelledby='matches-builder-title'>
                <h2 id='matches-builder-title'>Predictions ({active_digits}/10 Active)</h2>
                <div className='matches-page__setting-row'><label className='matches-page__switch'><input type='checkbox' checked={use_default_stake} onChange={event => setUseDefaultStake(event.target.checked)} />Use Default Stake</label><label>Default Stake<input type='number' min='0.35' step='0.01' value={default_stake} onChange={event => setDefaultStake(Math.max(0.35, Number(event.target.value) || 0.35))} /></label></div>
                <div className='matches-page__setting-row matches-page__setting-row--split'>
                    <label className='matches-page__switch'><input type='checkbox' checked={alternating} onChange={event => { const enabled = event.target.checked; setAlternating(enabled); setSelectedDigits(get_digits_for_trade(trade_mode, entry_condition, enabled)); }} />Alternating Mode <small>(Most ↔ Least)</small></label>
                    <label className='matches-page__switch'><input type='checkbox' checked={entry_enabled} onChange={event => setEntryEnabled(event.target.checked)} />Enable Entry Point <small>(Wait for condition before trading)</small></label>
                </div>
                {alternating && !alternating_ready && <p className='matches-page__feedback'>Select at least one digit from each group: most appearing and least appearing.</p>}
                <fieldset className='matches-page__entry'>
                    <legend>Entry Point Configuration</legend>
                    <label>Last N Digits<input type='number' min='1' max='50' value={entry_length} onChange={event => setEntryLength(Math.min(50, Math.max(1, Number(event.target.value) || 1)))} /></label>
                    <label>Condition<select value={entry_condition} onChange={event => { const condition = event.target.value as typeof entry_condition; setEntryCondition(condition); setSelectedDigits(get_digits_for_trade(trade_mode, condition, alternating)); }}><option value='all_most'>All Most Appearing</option><option value='all_least'>All Least Appearing</option><option value='all_either'>All Most OR All Least (Trade Opposite)</option></select></label>
                    <label>What to Trade<select value={trade_mode} onChange={event => { const mode = event.target.value as typeof trade_mode; setTradeMode(mode); setSelectedDigits(get_digits_for_trade(mode, entry_condition, alternating)); }}><option value='most'>Most Appearing</option><option value='least'>Least Appearing</option><option value='opposite_entry'>Opposite of Entry Condition</option></select></label>
                    <div className={`matches-page__entry-status ${entry_passed ? 'is-ready' : 'is-waiting'}`}><strong>Last {entry_length} digits:</strong> {recent_entry.join(', ') || 'Waiting for tick data'} · {entry_passed ? 'Entry condition met' : 'Entry condition not met — waiting'}</div>
                </fieldset>
                <label>Minimum digit frequency<select value={minimum_frequency} onChange={event => setMinimumFrequency(Number(event.target.value))}><option value={0}>No minimum</option><option value={10}>10% — slight edge</option><option value={12.1}>12.1% — optimal zone</option><option value={14}>14% — high signal</option></select></label>
                <div className='matches-page__limits'><label>Take Profit<input type='number' min='0' step='0.01' value={take_profit} onChange={event => setTakeProfit(Math.max(0, Number(event.target.value)))} /></label><label>Stop Loss<input type='number' min='0' step='0.01' value={stop_loss} onChange={event => setStopLoss(Math.max(0, Number(event.target.value)))} /></label></div>
                <div className='matches-page__digit-grid' aria-label='Digit prediction stakes'>{Array.from({ length: 10 }, (_, digit) => <div className={selected_digits.includes(digit) ? 'is-selected' : ''} key={digit}><label><input type='checkbox' checked={selected_digits.includes(digit)} onChange={() => toggle_digit(digit)} aria-label={`Trade digit ${digit}`} /><strong>{digit}</strong><small>{scan.sample_size ? (counts[digit] / scan.sample_size * 100).toFixed(1) : '0.0'}%</small></label><input type='number' min='0.35' step='0.01' value={use_default_stake ? default_stake : digit_stakes[digit] ?? default_stake} disabled={use_default_stake} onChange={event => setDigitStakes(current => ({ ...current, [digit]: Math.max(0.35, Number(event.target.value) || 0.35) }))} aria-label={`Stake for digit ${digit}`} /></div>)}</div>
                <div className='matches-page__total-stake'>Total stake: <strong>{formatAmount(total_stake, client.currency || 'USD')}</strong></div>
                {minimum_frequency > 0 && !frequency_filter_passed && <p className='matches-page__feedback'>Selected digits must all meet the minimum observed frequency ({minimum_frequency}%).</p>}
                {launch_message && <p className='matches-page__feedback' role='status'>{launch_message}</p>}
                <div className='matches-page__actions'>
                    <button className='matches-page__launch matches-page__launch--once' type='button' disabled={!!active_run || !selected_digits.length || is_loading || !scan.sample_size || !trade_pool_ready || !frequency_filter_passed} onClick={() => void configure_bot(true)}>Trade Once</button>
                    <button className='matches-page__launch matches-page__launch--auto' type='button' disabled={active_run === 'once' || (!active_run && (!selected_digits.length || is_loading || !scan.sample_size || !trade_pool_ready || !frequency_filter_passed))} onClick={active_run === 'auto' ? stop_auto_trading : () => void configure_bot(false)}>{active_run === 'auto' ? 'Stop Auto Trading' : 'Start Auto Trading'}</button>
                    {active_run === 'once' && <button className='matches-page__launch matches-page__launch--stop' type='button' onClick={stop_auto_trading} disabled={!stop_run}>Stop Trade Once</button>}
                </div>
                <p className='matches-page__handoff-note'>Runs here using Deriv’s live market feed and the shared trade activity panel. Live mode requires confirmation before real purchases.</p>
            </section>
            <p className='matches-page__note'>Frequency is descriptive, not predictive. Trading involves risk. Auto trading can place trades and lose money.</p>
            </div> : <section id='confidence-panel' className='matches-page__confidence' role='tabpanel' aria-labelledby='confidence-tab'>
                <h2>Digit Confidence</h2>
                <div className='matches-page__confidence-summary'>Sample: <strong>{scan.sample_size || 0} ticks</strong> · Market: <strong>{MARKETS.find(market => market.symbol === symbol)?.name ?? symbol}</strong></div>
                <div className='matches-page__confidence-list' role='table' aria-label='Digit frequency confidence'>
                    <div className='matches-page__confidence-row matches-page__confidence-row--header' role='row'><span role='columnheader'>Digit</span><span role='columnheader'>Observed frequency</span><span role='columnheader'>Confidence band</span><span role='columnheader'>Action</span></div>
                    {counts.map((count, digit) => {
                        const frequency = scan.sample_size ? count / scan.sample_size * 100 : 0;
                        const band = frequency < 10
                            ? { confidence: 'Below 50%', action: 'Do not trade', modifier: 'low' }
                            : frequency < 12.1
                              ? { confidence: '50%–69%', action: 'Caution', modifier: 'caution' }
                              : frequency <= 14
                                ? { confidence: '70%–84%', action: 'Optimal zone', modifier: 'optimal' }
                                : { confidence: '85%+', action: 'High signal', modifier: 'high' };
                        return <div className='matches-page__confidence-row' role='row' key={digit}><strong role='cell'>{digit}</strong><span role='cell'>{frequency.toFixed(2)}%</span><span role='cell' className={`matches-page__confidence-band matches-page__confidence-band--${band.modifier}`}>{band.confidence}</span><span role='cell'>{band.action}</span></div>;
                    })}
                </div>
            </section>}
        </main>
    );
};

const Matches = () => {
    const [symbol, setSymbol] = React.useState('R_100');
    const [sampleSize, setSampleSize] = React.useState<TSampleSize>(100);
    const [refreshKey, setRefreshKey] = React.useState(0);
    return <MatchesView symbol={symbol} sampleSize={sampleSize} onMarketChange={setSymbol} onSampleSizeChange={setSampleSize} onRefresh={() => setRefreshKey(value => value + 1)} key={`${symbol}-${sampleSize}-${refreshKey}`} />;
};

export default Matches;
