import React from 'react';
import { useHistory } from 'react-router-dom';

import { queueBotParameters, routes } from '@deriv/shared';

import useAIDigitScan, { TSampleSize } from '../Analyser/use-ai-digit-scan';

import './matches.scss';

const MARKETS = [
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
];

const SAMPLE_SIZES: TSampleSize[] = [100, 500, 1000, 5000];
type TDigitStake = Record<number, number>;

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
    const history = useHistory();
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);
    const [trade_side, setTradeSide] = React.useState<'most' | 'least'>('most');
    const [alternating, setAlternating] = React.useState(false);
    const [entry_enabled, setEntryEnabled] = React.useState(true);
    const [entry_length, setEntryLength] = React.useState(5);
    const [entry_condition, setEntryCondition] = React.useState<'all' | 'majority'>('all');
    const [use_default_stake, setUseDefaultStake] = React.useState(true);
    const [default_stake, setDefaultStake] = React.useState(0.5);
    const [take_profit, setTakeProfit] = React.useState(5);
    const [stop_loss, setStopLoss] = React.useState(10);
    const [selected_digits, setSelectedDigits] = React.useState<number[]>([]);
    const [digit_stakes, setDigitStakes] = React.useState<TDigitStake>({});
    const [launch_message, setLaunchMessage] = React.useState('');

    const counts = Array.isArray(scan.counts) ? scan.counts : Array.from({ length: 10 }, () => 0);
    const ranked = counts.map((count, digit) => ({ count, digit })).sort((a, b) => b.count - a.count || a.digit - b.digit);
    const most_ranked = [...ranked].slice(0, 5).map(item => item.digit);
    const least_ranked = ranked.slice(-5).map(item => item.digit);
    const rankedDigits = [...ranked].sort((a, b) => trade_side === 'most' ? b.count - a.count || a.digit - b.digit : a.count - b.count || a.digit - b.digit);
    const maxPercent = Math.max(...ranked.map(({ count }) => scan.sample_size ? count / scan.sample_size * 100 : 0), 1);
    const recommended = rankedDigits.slice(0, 5).map(item => item.digit);
    const digits = quotes.map(quote => {
        const text = Number(quote).toFixed(quote_precision ?? 2).replace('.', '');
        return Number(text.slice(-1));
    });
    const recent_entry = digits.slice(-entry_length);
    const matching_count = recent_entry.filter(digit => recommended.includes(digit)).length;
    const entry_passed = !entry_enabled || (recent_entry.length === entry_length && (entry_condition === 'all' ? matching_count === entry_length : matching_count > entry_length / 2));
    const active_digits = selected_digits.length;
    const total_stake = selected_digits.reduce((sum, digit) => sum + (use_default_stake ? default_stake : digit_stakes[digit] || 0), 0);
    const most_selected = selected_digits.filter(digit => most_ranked.includes(digit));
    const least_selected = selected_digits.filter(digit => least_ranked.includes(digit));
    const alternating_ready = !alternating || (most_selected.length > 0 && least_selected.length > 0);

    const toggle_digit = (digit: number) => setSelectedDigits(current => current.includes(digit) ? current.filter(item => item !== digit) : [...current, digit].sort());
    const choose_side = (side: 'most' | 'least') => {
        setTradeSide(side);
    };
    const configure_bot = () => {
        if (!selected_digits.length) {
            setLaunchMessage('Select at least one digit to configure a bot.');
            return;
        }
        if (!alternating_ready) {
            setLaunchMessage('Alternating mode needs at least one selected digit from both the most and least groups.');
            return;
        }
        const most_pool = alternating ? most_selected : most_ranked;
        const least_pool = alternating ? least_selected : least_ranked;
        const first_digit = selected_digits[0];
        const stakes: TDigitStake = {};
        Array.from({ length: 10 }, (_, digit) => {
            stakes[digit] = use_default_stake ? default_stake : digit_stakes[digit] || default_stake;
        });
        queueBotParameters({
            symbol,
            mode: 'match_diff',
            digit: first_digit,
            barrier: first_digit,
            amount: stakes[first_digit],
            run_after_apply: true,
            matches: {
                digits: selected_digits,
                most_digits: most_pool,
                least_digits: least_pool,
                digit_stakes: stakes,
                alternating,
                entry_enabled,
                entry_length,
                entry_condition,
                entry_digits: recommended,
                take_profit,
                stop_loss,
            },
        });
        history.push(routes.bot);
    };

    return (
        <main className='matches-page'>
            <h1>♛ Matches</h1>
            <section className='matches-page__controls' aria-label='Matches controls'>
                <label><span>Market</span><select value={symbol} onChange={event => onMarketChange(event.target.value)} aria-label='Market'>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}</select></label>
                <button className='matches-page__refresh' type='button' onClick={onRefresh} aria-label='Refresh ticks'>↻</button>
                <span className='matches-page__status' role='status'>{is_loading ? 'Loading…' : error || (connection_status === 'connected' ? 'Live' : 'Disconnected')}</span>
                <label><span>Ticks</span><select value={sampleSize} onChange={event => onSampleSizeChange(Number(event.target.value) as TSampleSize)} aria-label='Tick sample size'>{SAMPLE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
            </section>

            <section className='matches-page__chart' aria-label='Last digit frequency'>
                {ranked.map(({ digit, count }, index) => {
                    const percent = scan.sample_size ? count / scan.sample_size * 100 : 0;
                    return <div className={`matches-page__bar ${index < 5 ? 'matches-page__bar--common' : 'matches-page__bar--rare'}`} key={digit}><span className='matches-page__percent'>{percent.toFixed(2)}%</span><div style={{ height: `${Math.max(percent / maxPercent * 100, 8)}%` }}><b>{digit}</b><small>{count}</small></div></div>;
                })}
                {is_loading && <div className='matches-page__loading'>Loading tick data…</div>}
            </section>
            <section className='matches-page__recent-ticks' aria-label='Recent last digits'>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} className={digit % 2 ? 'is-odd' : 'is-even'}>{digit}</span>)}</section>
            <section className='matches-page__legend'><button type='button' aria-pressed={trade_side === 'most'} onClick={() => choose_side('most')}>Match most appearing digits</button><button type='button' aria-pressed={trade_side === 'least'} onClick={() => choose_side('least')}>Match least appearing digits</button></section>

            <section className='matches-page__builder' aria-labelledby='matches-builder-title'>
                <h2 id='matches-builder-title'>Predictions ({active_digits}/10 Active)</h2>
                <div className='matches-page__setting-row'><label className='matches-page__switch'><input type='checkbox' checked={use_default_stake} onChange={event => setUseDefaultStake(event.target.checked)} />Use Default Stake</label><label>Default Stake<input type='number' min='0.35' step='0.01' value={default_stake} onChange={event => setDefaultStake(Math.max(0.35, Number(event.target.value) || 0.35))} /></label></div>
                <div className='matches-page__setting-row matches-page__setting-row--split'>
                    <label className='matches-page__switch'><input type='checkbox' checked={alternating} onChange={event => setAlternating(event.target.checked)} />Alternating Mode <small>(Most ↔ Least)</small></label>
                    <label className='matches-page__switch'><input type='checkbox' checked={entry_enabled} onChange={event => setEntryEnabled(event.target.checked)} />Enable Entry Point <small>(Wait for condition before trading)</small></label>
                </div>
                {alternating && !alternating_ready && <p className='matches-page__feedback'>Select at least one digit from each group: most appearing and least appearing.</p>}
                <fieldset className='matches-page__entry'>
                    <legend>Entry Point Configuration</legend>
                    <label>Last N Digits<input type='number' min='1' max='50' value={entry_length} onChange={event => setEntryLength(Math.min(50, Math.max(1, Number(event.target.value) || 1)))} /></label>
                    <label>Condition<select value={entry_condition} onChange={event => setEntryCondition(event.target.value as 'all' | 'majority')}><option value='all'>All {trade_side === 'most' ? 'Most' : 'Least'} Appearing</option><option value='majority'>Majority {trade_side === 'most' ? 'Most' : 'Least'} Appearing</option></select></label>
                    <label>What to Trade<select value={trade_side} onChange={event => choose_side(event.target.value as 'most' | 'least')}><option value='most'>Most Appearing</option><option value='least'>Least Appearing</option></select></label>
                    <div className={`matches-page__entry-status ${entry_passed ? 'is-ready' : 'is-waiting'}`}><strong>Last {entry_length} digits:</strong> {recent_entry.join(', ') || 'Waiting for tick data'} · {entry_passed ? 'Entry condition met' : 'Entry condition not met — waiting'}</div>
                </fieldset>
                <div className='matches-page__limits'><label>Take Profit<input type='number' min='0' step='0.01' value={take_profit} onChange={event => setTakeProfit(Math.max(0, Number(event.target.value)))} /></label><label>Stop Loss<input type='number' min='0' step='0.01' value={stop_loss} onChange={event => setStopLoss(Math.max(0, Number(event.target.value)))} /></label></div>
                <div className='matches-page__digit-grid' aria-label='Digit prediction stakes'>{Array.from({ length: 10 }, (_, digit) => <div className={selected_digits.includes(digit) ? 'is-selected' : ''} key={digit}><label><input type='checkbox' checked={selected_digits.includes(digit)} onChange={() => toggle_digit(digit)} aria-label={`Trade digit ${digit}`} /><strong>{digit}</strong><small>{scan.sample_size ? (counts[digit] / scan.sample_size * 100).toFixed(1) : '0.0'}%</small></label><input type='number' min='0.35' step='0.01' value={use_default_stake ? default_stake : digit_stakes[digit] ?? default_stake} disabled={use_default_stake} onChange={event => setDigitStakes(current => ({ ...current, [digit]: Math.max(0.35, Number(event.target.value) || 0.35) }))} aria-label={`Stake for digit ${digit}`} /></div>)}</div>
                <div className='matches-page__total-stake'>Total stake: <strong>{total_stake.toFixed(2)} {scan.sample_size ? '' : ''}</strong></div>
                {launch_message && <p className='matches-page__feedback' role='status'>{launch_message}</p>}
                <button className='matches-page__launch' type='button' disabled={!selected_digits.length || is_loading || !scan.sample_size || !alternating_ready} onClick={configure_bot}>Start Auto Trading</button>
                <p className='matches-page__handoff-note'>Opens Bot Builder and starts with the selected digits, entry rule, alternating mode, stake plan, and run profit/loss limits. Live mode requires confirmation before trading.</p>
            </section>
            <p className='matches-page__note'>Frequency is descriptive, not predictive. Trading involves risk. Auto trading can place trades and lose money.</p>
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
