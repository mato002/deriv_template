import React from 'react';

import useAIDigitScan from '../Analyser/use-ai-digit-scan';
import { lastDigitFromQuote } from '../Analyser/digit-scan';

import './auto-strategy.scss';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_15', name: 'Volatility 15 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_30', name: 'Volatility 30 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_90', name: 'Volatility 90 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index' },
    { symbol: '1HZ15V', name: 'Volatility 15 (1s) Index' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
];

type TSettings = {
    market: string;
    prediction: 'Over' | 'Under';
    barrier: string;
    duration: string;
    sample: string;
    scanAll: boolean;
    switchWins: string;
    switchLosses: string;
    green: string;
    second: string;
    red: string;
    stake: string;
    takeProfit: string;
    stopLoss: string;
};
type TMarketRowProps = {
    market: (typeof MARKETS)[number];
    running: boolean;
    settings: TSettings;
    onSignal: (market: string, signal: string) => void;
};

const MarketRow = ({ market, running, settings, onSignal }: TMarketRowProps) => {
    const { scan, quotes, quote_precision, error, connection_status } = useAIDigitScan(market.symbol, 100);
    const recent = quotes.slice(-8).map(quote => lastDigitFromQuote(quote, quote_precision));
    const current = quotes[quotes.length - 1];
    const counts = scan.counts;
    const top = counts.reduce((best, count, digit) => (count > counts[best] ? digit : best), 0);
    const pred = settings.prediction === 'Over' ? top > Number(settings.barrier) : top < Number(settings.barrier);
    const qualifies = running && quotes.length >= 20 && pred;
    React.useEffect(() => {
        onSignal(market.symbol, qualifies ? `DIGIT${settings.prediction.toUpperCase()}` : 'Waiting');
    }, [market.symbol, qualifies, settings.prediction, onSignal]);
    const precision = quote_precision ?? 2;
    return (
        <tr>
            <td>{market.name}</td>
            <td>{current === undefined ? '—' : current.toFixed(precision)}</td>
            <td className='as__recent'>{recent.length ? recent.join(' ') : 'Connecting…'}</td>
            <td>
                <span className={`as__signal${qualifies ? ' is-signal' : ''}`} title={error || connection_status}>
                    {error ? 'Offline' : qualifies ? `DIGIT${settings.prediction.toUpperCase()}` : 'Waiting'}
                </span>
            </td>
        </tr>
    );
};

const AutoStrategy = () => {
    const [settings, setSettings] = React.useState<TSettings>({
        market: 'R_10',
        prediction: 'Over',
        barrier: '2',
        duration: '1',
        sample: '100',
        scanAll: true,
        switchWins: '3',
        switchLosses: '1',
        green: 'Below prediction barrier',
        second: 'Off',
        red: 'Off',
        stake: '1',
        takeProfit: '5',
        stopLoss: '20',
    });
    const [running, setRunning] = React.useState(false);
    const [signals, setSignals] = React.useState<Record<string, string>>({});
    const [message, setMessage] = React.useState('');
    const [trades] = React.useState<Array<{ market: string; type: string; stake: string; pl: string }>>([]);
    const visibleMarkets = settings.scanAll ? MARKETS : MARKETS.filter(market => market.symbol === settings.market);
    const update = (key: keyof TSettings, value: string | boolean) =>
        setSettings(previous => ({ ...previous, [key]: value }));
    const recordSignal = React.useCallback(
        (market: string, signal: string) =>
            setSignals(previous => (previous[market] === signal ? previous : { ...previous, [market]: signal })),
        []
    );
    const signalCount = Object.values(signals).filter(signal => signal !== 'Waiting').length;
    const field = (label: string, key: keyof TSettings, type: 'text' | 'number' = 'text') => (
        <label className='as__field'>
            <span>{label}</span>
            <input type={type} value={String(settings[key])} onChange={event => update(key, event.target.value)} />
        </label>
    );

    const start = async () => {
        if (!running) {
            setMessage('Scanning live tick history for the selected frequency condition.');
            setRunning(true);
            return;
        }
        setRunning(false);
        setMessage('Market scan stopped.');
    };

    return (
        <main className='as'>
            <h1>Green Bar Red Bar auto trader</h1>
            <div className='as__layout'>
                <aside className='as__strategy'>
                    <small>STRATEGIES</small>
                    <button className='is-active' type='button'>
                        <b>↗</b>
                        <span>
                            <strong>Over &amp; Under Market Flip</strong>
                            <small>Trade Over or Under on green/red bar matches.</small>
                        </span>
                    </button>
                    <button
                        type='button'
                        onClick={() => setMessage('Frequency strategy selected. Adjust the frequency filters below.')}
                    >
                        <b>↘</b>
                        <span>
                            <strong>Under-bar frequency match</strong>
                            <small>Choose below/above conditions for each frequency bar.</small>
                        </span>
                    </button>
                </aside>
                <div className='as__main'>
                    <section className='as__card as__form'>
                        <label className='as__field as__wide'>
                            <span>Market</span>
                            <select value={settings.market} onChange={event => update('market', event.target.value)}>
                                {MARKETS.map(m => (
                                    <option key={m.symbol} value={m.symbol}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className='as__field'>
                            <span>Prediction</span>
                            <select
                                value={settings.prediction}
                                onChange={event => update('prediction', event.target.value)}
                            >
                                <option>Over</option>
                                <option>Under</option>
                            </select>
                        </label>
                        {field('Barrier', 'barrier', 'number')}
                        {field('Switch market after wins', 'switchWins', 'number')}
                        {field('Switch market after losses', 'switchLosses', 'number')}
                        {field('Duration (ticks)', 'duration', 'number')}
                        <label className='as__check'>
                            <input
                                type='checkbox'
                                checked={settings.scanAll}
                                onChange={event => update('scanAll', event.target.checked)}
                            />{' '}
                            Scan all markets
                        </label>
                        {field('Analysis sample (ticks)', 'sample', 'number')}
                        <label className='as__field'>
                            <span>Most frequent (green)</span>
                            <select value={settings.green} onChange={event => update('green', event.target.value)}>
                                <option>Below prediction barrier</option>
                                <option>Above prediction barrier</option>
                                <option>Most frequent digit</option>
                            </select>
                        </label>
                        <label className='as__field'>
                            <span>Second most frequent</span>
                            <select value={settings.second} onChange={event => update('second', event.target.value)}>
                                <option>Off</option>
                                <option>Below prediction barrier</option>
                                <option>Above prediction barrier</option>
                            </select>
                        </label>
                        <label className='as__field'>
                            <span>Least frequent (red)</span>
                            <select value={settings.red} onChange={event => update('red', event.target.value)}>
                                <option>Off</option>
                                <option>Below prediction barrier</option>
                                <option>Above prediction barrier</option>
                            </select>
                        </label>
                        <p className='as__note'>
                            Frequency filters describe recent history; they do not guarantee the next digit.
                        </p>
                        <div className='as__digits'>
                            {Array.from({ length: 10 }, (_, digit) => (
                                <span
                                    key={digit}
                                    className={`as__digit as__digit--${digit === 0 ? 'green' : digit < 6 ? 'amber' : 'red'}`}
                                >
                                    <b>{digit}</b>
                                    <small>—%</small>
                                </span>
                            ))}
                        </div>
                        <div className='as__money'>
                            {field('Stake (USD)', 'stake', 'number')}
                            {field('Take profit', 'takeProfit', 'number')}
                            {field('Stop loss', 'stopLoss', 'number')}
                        </div>
                        <label className='as__check'>
                            <input type='checkbox' /> Enable martingale
                        </label>
                        <button className='as__run' type='button' onClick={start}>
                            {running ? 'Stop strategy' : 'Run strategy'}
                        </button>
                        {message && (
                            <p className='as__message' aria-live='polite'>
                                {message}
                                {running
                                    ? ` ${signalCount} market signal${signalCount === 1 ? '' : 's'} currently match.`
                                    : ''}
                            </p>
                        )}
                    </section>
                    <section className='as__card as__results'>
                        <div className='as__stats'>
                            <div>
                                <small>Session P/L</small>
                                <b>0.00 USD</b>
                            </div>
                            <div>
                                <small>Markets</small>
                                <b>{visibleMarkets.length}</b>
                            </div>
                            <div>
                                <small>Trades</small>
                                <b>{trades.length}</b>
                            </div>
                        </div>
                        <h2>Active Markets ({visibleMarkets.length})</h2>
                        <div className='as__table-wrap'>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Market</th>
                                        <th>Quote</th>
                                        <th>Recent digits</th>
                                        <th>Signal</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibleMarkets.map(market => (
                                        <MarketRow
                                            key={market.symbol}
                                            market={market}
                                            running={running}
                                            settings={settings}
                                            onSignal={recordSignal}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <h2>Trade history</h2>
                        <div className='as__table-wrap'>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Market</th>
                                        <th>Type</th>
                                        <th>Stake</th>
                                        <th>P/L</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {trades.length ? (
                                        trades.map((trade, index) => (
                                            <tr key={index}>
                                                <td>{trade.market}</td>
                                                <td>{trade.type}</td>
                                                <td>{trade.stake}</td>
                                                <td>{trade.pl}</td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={4}>No trades yet.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </main>
    );
};

export default AutoStrategy;
