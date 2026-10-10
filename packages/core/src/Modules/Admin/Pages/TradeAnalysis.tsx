import { useMemo, useState } from 'react';
import { useHistory } from 'react-router-dom';

import type { TSampleSize } from '../../Analyser/use-ai-digit-scan';
import useAIDigitScan from '../../Analyser/use-ai-digit-scan';
import { analyseWalkForward } from '../../Analyser/walk-forward-analysis';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
];

const cardStyle = { padding: '1rem' };
const mutedStyle = { color: 'var(--text-disabled, #777777)', fontSize: '0.875rem' };

const TradeAnalysis = () => {
    const history = useHistory();
    const [symbol, setSymbol] = useState('R_100');
    const [sampleSize, setSampleSize] = useState<TSampleSize>(1000);
    const [analysisType, setAnalysisType] = useState<'digits' | 'accumulators'>('digits');
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, sampleSize);
    const validation = useMemo(() => analyseWalkForward(quotes, 100, quote_precision), [quotes, quote_precision]);

    const accumulatorStats = useMemo(() => {
        const returns = quotes.slice(1).flatMap((quote, index) => {
            const previous = quotes[index];
            if (!previous || !Number.isFinite(quote) || !Number.isFinite(previous)) return [];
            return [Math.abs(((quote - previous) / previous) * 100)];
        });
        const positiveMoves = quotes.slice(1).filter((quote, index) => quote > quotes[index]).length;
        const totalMoves = Math.max(quotes.length - 1, 0);

        return {
            averageAbsoluteMove: returns.length ? returns.reduce((sum, value) => sum + value, 0) / returns.length : 0,
            largestAbsoluteMove: returns.length ? Math.max(...returns) : 0,
            positiveMoveRate: totalMoves ? (positiveMoves / totalMoves) * 100 : 0,
            observations: returns.length,
        };
    }, [quotes]);

    const conditionalTransitions = scan.markovMatrix.transitions
        .filter(transition => transition.from === scan.latest)
        .sort((left, right) => right.count - left.count);
    const conditionedCount = conditionalTransitions.reduce((sum, transition) => sum + transition.count, 0);
    const matchDigit = scan.counts.indexOf(Math.max(...scan.counts));
    const differDigit = scan.counts.indexOf(Math.min(...scan.counts));

    const openStrategyDraft = (condition: 'matches' | 'differs', digit: number) => {
        const params = new URLSearchParams({ market: symbol, condition, digit: String(digit) });
        history.push(`/admin/strategies?${params.toString()}`);
    };

    return (
        <div className='admin-trade-analysis'>
            <div className='admin-page-header'>
                <h2 className='admin-page-title'>Trade Analysis</h2>
                <p style={mutedStyle}>Live tick statistics for digit options and accumulator market conditions.</p>
            </div>

            <div className='admin-grid admin-grid--2' style={{ marginBottom: '1rem' }}>
                <div className='admin-card' style={cardStyle}>
                    <label htmlFor='analysis-market'>Market</label>
                    <select id='analysis-market' value={symbol} onChange={event => setSymbol(event.target.value)}>
                        {MARKETS.map(market => (
                            <option key={market.symbol} value={market.symbol}>
                                {market.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div className='admin-card' style={cardStyle}>
                    <label htmlFor='analysis-type'>Contract analysis</label>
                    <select
                        id='analysis-type'
                        value={analysisType}
                        onChange={event => setAnalysisType(event.target.value as typeof analysisType)}
                    >
                        <option value='digits'>Digit options</option>
                        <option value='accumulators'>Accumulators</option>
                    </select>
                </div>
                <div className='admin-card' style={cardStyle}>
                    <label htmlFor='analysis-sample'>Tick sample</label>
                    <select
                        id='analysis-sample'
                        value={sampleSize}
                        onChange={event => setSampleSize(Number(event.target.value) as TSampleSize)}
                    >
                        {[100, 500, 1000, 5000].map(size => (
                            <option key={size} value={size}>
                                {size.toLocaleString()} ticks
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className='admin-card' style={{ ...cardStyle, marginBottom: '1rem' }} role='status'>
                {is_loading
                    ? `Loading recent tick history for ${symbol}…`
                    : error
                      ? `Could not load tick history: ${error}`
                      : `${connection_status === 'connected' ? 'Live data connected' : 'Waiting for market data'} · ${scan.sample_size} ticks in the rolling sample`}
            </div>

            <section
                className='admin-card'
                style={{ ...cardStyle, marginBottom: '1rem' }}
                aria-labelledby='walk-forward-title'
            >
                <h3 className='admin-card__title' id='walk-forward-title'>
                    Walk-forward signal check
                </h3>
                <p style={mutedStyle}>
                    Each replay prediction uses earlier ticks only. This is a one-step historical check, not a live
                    signal or proof of a profitable strategy.
                </p>
                <div className='admin-grid admin-grid--3'>
                    {[
                        { label: 'Matches (next digit)', result: validation.matches },
                        { label: 'Over 4 / Under 5', result: validation.overUnder },
                        { label: 'Rise / Fall (next tick)', result: validation.riseFall },
                    ].map(({ label, result }) => {
                        const enoughData = result.observations > 0;
                        const beatBaseline = enoughData && result.accuracyLift > 0;
                        return (
                            <article
                                key={label}
                                style={{
                                    border: '1px solid var(--border-normal, #e5e7eb)',
                                    borderRadius: '8px',
                                    padding: '0.85rem',
                                }}
                            >
                                <strong>{label}</strong>
                                <p style={{ margin: '0.5rem 0 0' }}>
                                    Replay accuracy: {enoughData ? `${(result.modelAccuracy * 100).toFixed(1)}%` : '—'}
                                </p>
                                <p style={{ margin: '0.25rem 0' }}>
                                    Prior-only baseline:{' '}
                                    {enoughData ? `${(result.baselineAccuracy * 100).toFixed(1)}%` : '—'}
                                </p>
                                <p style={mutedStyle}>
                                    {enoughData
                                        ? `${result.observations.toLocaleString()} predictions · ${beatBaseline ? 'above' : 'not above'} baseline by ${Math.abs(result.accuracyLift * 100).toFixed(1)} pp`
                                        : `Need at least 101 ticks; currently ${quotes.length}.`}
                                </p>
                                <span>
                                    {beatBaseline
                                        ? 'Historical lift observed; needs forward testing'
                                        : 'No historical edge demonstrated'}
                                </span>
                            </article>
                        );
                    })}
                </div>
            </section>

            {analysisType === 'digits' ? (
                <>
                    <div className='admin-grid admin-grid--4'>
                        <div className='admin-card admin-stat'>
                            <div className='admin-stat__value'>{scan.sample_size ? scan.latest : '—'}</div>
                            <div className='admin-stat__label'>Latest digit</div>
                        </div>
                        <div className='admin-card admin-stat'>
                            <div className='admin-stat__value'>{scan.sample_size ? matchDigit : '—'}</div>
                            <div className='admin-stat__label'>Most frequent digit</div>
                        </div>
                        <div className='admin-card admin-stat'>
                            <div className='admin-stat__value'>{scan.sample_size ? differDigit : '—'}</div>
                            <div className='admin-stat__label'>Least frequent digit</div>
                        </div>
                        <div className='admin-card admin-stat'>
                            <div className='admin-stat__value'>{conditionedCount}</div>
                            <div className='admin-stat__label'>Transitions after latest digit</div>
                        </div>
                    </div>

                    <div className='admin-grid admin-grid--2' style={{ marginTop: '1rem' }}>
                        <div className='admin-card' style={cardStyle}>
                            <h3 className='admin-card__title'>Digit distribution</h3>
                            <p style={mutedStyle}>
                                Historical frequency in the displayed sample; it does not predict the next tick.
                            </p>
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                    gap: '0.5rem',
                                }}
                            >
                                {scan.counts.map((count, digit) => (
                                    <div key={digit} style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span>Digit {digit}</span>
                                        <span>
                                            {scan.sample_size
                                                ? `${((count / scan.sample_size) * 100).toFixed(1)}% (${count})`
                                                : '—'}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className='admin-card' style={cardStyle}>
                            <h3 className='admin-card__title'>Observed next digits</h3>
                            <p style={mutedStyle}>
                                {scan.sample_size
                                    ? `After digit ${scan.latest}, ranked by observed frequency. Based on ${conditionedCount} matching transitions.`
                                    : 'Waiting for tick history.'}
                            </p>
                            {conditionalTransitions.length ? (
                                conditionalTransitions.slice(0, 5).map(transition => (
                                    <div
                                        key={transition.to}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            padding: '0.35rem 0',
                                        }}
                                    >
                                        <span>Digit {transition.to}</span>
                                        <span>
                                            {((transition.count / conditionedCount) * 100).toFixed(1)}% (
                                            {transition.count})
                                        </span>
                                    </div>
                                ))
                            ) : (
                                <p style={mutedStyle}>Not enough transitions for this digit yet.</p>
                            )}
                            <p style={{ ...mutedStyle, marginTop: '1rem' }}>
                                Matches candidate: {matchDigit} · Differs barrier candidate: {differDigit}. These are
                                sample rankings, not trade instructions.
                            </p>
                            {scan.sample_size > 0 && (
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                                    <button type='button' onClick={() => openStrategyDraft('matches', matchDigit)}>
                                        Draft Matches {matchDigit}
                                    </button>
                                    <button type='button' onClick={() => openStrategyDraft('differs', differDigit)}>
                                        Draft Differs {differDigit}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            ) : (
                <div className='admin-grid admin-grid--2'>
                    <div className='admin-card' style={cardStyle}>
                        <h3 className='admin-card__title'>Recent movement profile</h3>
                        <p style={mutedStyle}>
                            Descriptive price movement across adjacent ticks in the rolling sample.
                        </p>
                        <p>Average absolute move: {accumulatorStats.averageAbsoluteMove.toFixed(4)}%</p>
                        <p>Largest one-tick move: {accumulatorStats.largestAbsoluteMove.toFixed(4)}%</p>
                        <p>Upward ticks: {accumulatorStats.positiveMoveRate.toFixed(1)}%</p>
                        <p>Measured moves: {accumulatorStats.observations}</p>
                    </div>
                    <div className='admin-card' style={cardStyle}>
                        <h3 className='admin-card__title'>Accumulator context</h3>
                        <p>
                            Accumulators grow while price stays within the contract barriers. These tick statistics
                            describe recent movement only; they do not estimate the chance that a contract will survive
                            or reach a target.
                        </p>
                        <p style={mutedStyle}>
                            Review the selected market, contract barriers, growth rate, and stake in the trade form
                            before placing an order.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TradeAnalysis;
