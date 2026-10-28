import React from 'react';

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
    const { scan, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);
    const rankedDigits = scan.counts
        .map((count, digit) => ({ count, digit }))
        .sort((left, right) => right.count - left.count || left.digit - right.digit);
    const maxPercent = Math.max(...rankedDigits.map(({ count }) => (scan.sample_size ? (count / scan.sample_size) * 100 : 0)), 1);

    return (
        <main className='matches-page'>
            <h1>♛ Matches</h1>
            <section className='matches-page__controls' aria-label='Matches controls'>
                <label>
                    <span>Market</span>
                    <select value={symbol} onChange={event => onMarketChange(event.target.value)} aria-label='Market'>
                        {MARKETS.map(market => (
                            <option key={market.symbol} value={market.symbol}>{market.name}</option>
                        ))}
                    </select>
                </label>
                <button className='matches-page__refresh' type='button' onClick={onRefresh} aria-label='Refresh ticks'>↻</button>
                <span className='matches-page__status' role='status'>
                    {is_loading ? 'Loading…' : error || (connection_status === 'connected' ? 'Live' : 'Disconnected')}
                </span>
                <label>
                    <span>Ticks</span>
                    <select value={sampleSize} onChange={event => onSampleSizeChange(Number(event.target.value) as TSampleSize)} aria-label='Tick sample size'>
                        {SAMPLE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}
                    </select>
                </label>
            </section>

            <section className='matches-page__chart' aria-label='Last digit frequency'>
                {rankedDigits.map(({ digit, count }, index) => {
                    const percent = scan.sample_size ? (count / scan.sample_size) * 100 : 0;
                    return (
                        <div className={`matches-page__bar ${index < 5 ? 'matches-page__bar--common' : 'matches-page__bar--rare'}`} key={digit}>
                            <span className='matches-page__percent'>{percent.toFixed(2)}%</span>
                            <div style={{ height: `${Math.max((percent / maxPercent) * 100, 8)}%` }}>
                                <b>{digit}</b>
                                <small>{count}</small>
                            </div>
                        </div>
                    );
                })}
                {is_loading && <div className='matches-page__loading'>Loading tick data…</div>}
            </section>
            <section className='matches-page__legend'>
                <div>Most appearing digits</div>
                <div>Least appearing digits</div>
            </section>
            <p className='matches-page__note'>Frequency of the last digit in the latest {scan.sample_size || sampleSize} ticks. Past frequency does not predict the next tick.</p>
        </main>
    );
};

const Matches = () => {
    const [symbol, setSymbol] = React.useState('R_100');
    const [sampleSize, setSampleSize] = React.useState<TSampleSize>(100);
    const [refreshKey, setRefreshKey] = React.useState(0);
    return (
        <MatchesView
            symbol={symbol}
            sampleSize={sampleSize}
            onMarketChange={setSymbol}
            onSampleSizeChange={setSampleSize}
                onRefresh={() => setRefreshKey(value => value + 1)}
                key={`${symbol}-${sampleSize}-${refreshKey}`}
        />
    );
};

export default Matches;
