import React from 'react';

import { Localize } from '@deriv-com/translations';

import { lastDigitFromQuote, pct } from './digit-scan';
import useDigitScan from './use-digit-scan';

type TView = 'analysis' | 'digit' | 'dcircles' | 'ldp';
type TTradeType = 'digit_frequency' | 'even_odd' | 'over_under' | 'match_diff' | 'rise_fall';

const MARKETS = [
    { symbol: 'R_100', label: 'Volatility 100 Index', short: 'Vol. 100' },
    { symbol: 'R_10', label: 'Volatility 10 Index', short: 'Vol. 10' },
    { symbol: 'R_25', label: 'Volatility 25 Index', short: 'Vol. 25' },
    { symbol: 'R_50', label: 'Volatility 50 Index', short: 'Vol. 50' },
    { symbol: 'R_75', label: 'Volatility 75 Index', short: 'Vol. 75' },
    { symbol: '1HZ10V', label: 'Volatility 10 (1s)', short: 'Vol. 10 (1s)' },
    { symbol: '1HZ25V', label: 'Volatility 25 (1s)', short: 'Vol. 25 (1s)' },
    { symbol: '1HZ50V', label: 'Volatility 50 (1s)', short: 'Vol. 50 (1s)' },
    { symbol: '1HZ75V', label: 'Volatility 75 (1s)', short: 'Vol. 75 (1s)' },
    { symbol: '1HZ100V', label: 'Volatility 100 (1s)', short: 'Vol. 100 (1s)' },
];

const AnalysisViews = ({ analysisTool }: { analysisTool: React.ReactNode }) => {
    const [view, setView] = React.useState<TView>('analysis');
    const [symbol, setSymbol] = React.useState(MARKETS[0].symbol);
    const [sampleSize, setSampleSize] = React.useState(120);
    const [tradeType, setTradeType] = React.useState<TTradeType>('even_odd');
    const [overBarrier, setOverBarrier] = React.useState(4);
    const [underBarrier, setUnderBarrier] = React.useState(5);
    const [matchDigit, setMatchDigit] = React.useState(5);
    const { scan, quotes, is_loading, error } = useDigitScan(symbol, overBarrier, matchDigit, 0, sampleSize);
    const digits = React.useMemo(() => quotes.map(quote => lastDigitFromQuote(quote)), [quotes]);
    const latestPrice = quotes.length ? Number(quotes[quotes.length - 1]).toFixed(2) : '—';
    const digitStreak = (matches: (digit: number) => boolean) => {
        let count = 0;
        for (let index = digits.length - 1; index >= 0 && matches(digits[index]); index--) count++;
        return count;
    };
    const trend = quotes.slice(1).map((quote, index) => Number(quote) >= Number(quotes[index]) ? 'Rise' : 'Fall');
    const trendStreak = (direction?: string) => {
        let count = 0;
        for (let index = trend.length - 1; index >= 0 && trend[index] === direction; index--) count++;
        return count;
    };
    const overHistory = digits.slice(-10).map(digit => ({ label: String(digit), won: digit > overBarrier || digit < underBarrier }));
    const matchHistory = digits.slice(-10).map(digit => ({ label: String(digit), won: digit === matchDigit }));
    const parityHistory = digits.slice(-10).map(digit => ({ label: String(digit), won: digit % 2 === 0 }));
    const trendHistory = trend.slice(-10).map(direction => ({ label: direction === 'Rise' ? 'R' : 'F', won: direction === 'Rise' }));
    const over = digits.filter(digit => digit > overBarrier).length;
    const under = digits.filter(digit => digit < underBarrier).length;
    const rising = trend.filter(direction => direction === 'Rise').length;
    const falling = Math.max(0, quotes.length - 1 - rising);
    const ldpOver = digits.filter(digit => digit > 4).length;
    const ldpUnder = digits.length - ldpOver;
    const chartPoints = quotes.slice(-50).map((quote, index, all) => {
        const values = all.map(Number);
        const range = Math.max(...values) - Math.min(...values) || 1;
        return `${(index / Math.max(1, all.length - 1)) * 100},${90 - ((Number(quote) - Math.min(...values)) / range) * 80}`;
    }).join(' ');

    return (
        <div className='analysis-tool-page'>
            <nav className='analysis-tool-page__tabs' aria-label='Analysis views' role='tablist'>
                {([
                    ['analysis', 'Analysis Tool'],
                    ['digit', 'Digit Analyser'],
                    ['dcircles', 'DCircles'],
                    ['ldp', 'LDP Analyzer'],
                ] as const).map(([id, label]) => (
                    <button key={id} type='button' role='tab' aria-selected={view === id} onClick={() => setView(id)}>
                        {label}
                    </button>
                ))}
            </nav>
            {view === 'digit' ? analysisTool : view === 'analysis' ? (
                <BasicAnalysisTool
                    symbol={symbol}
                    onSymbolChange={setSymbol}
                    tradeType={tradeType}
                    onTradeTypeChange={setTradeType}
                    overBarrier={overBarrier}
                    onOverBarrierChange={setOverBarrier}
                    underBarrier={underBarrier}
                    onUnderBarrierChange={setUnderBarrier}
                    sampleSize={sampleSize}
                    onSampleSizeChange={setSampleSize}
                    scan={scan}
                    digits={digits}
                    price={latestPrice}
                    quotes={quotes}
                    isLoading={is_loading}
                    error={error}
                />
            ) : (
                <main className='analysis-tool-page__view'>
                    {view === 'ldp' && (
                        <nav className='analysis-tool-page__markets' aria-label='Synthetic markets'>
                            {MARKETS.map(market => (
                                <button key={market.symbol} type='button' className={symbol === market.symbol ? 'is-active' : ''} onClick={() => setSymbol(market.symbol)}>
                                    {market.short}
                                </button>
                            ))}
                        </nav>
                    )}
                    <section className='analysis-tool-page__controls'>
                        <label>Market<select value={symbol} onChange={event => setSymbol(event.target.value)}>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.label}</option>)}</select></label>
                        <label>Ticks<input type='number' min={20} max={1000} step={10} value={sampleSize} onChange={event => setSampleSize(Math.min(1000, Math.max(20, Number(event.target.value) || 20)))} aria-label='Ticks to analyze' /></label>
                        <div className='analysis-tool-page__price'>Price <strong>{latestPrice}</strong></div>
                        {error && <span role='status'>{error}</span>}
                    </section>
                    {view === 'dcircles' ? (
                        <>
                            <section className='analysis-tool-page__circles' aria-label='Last digit percentages'>
                                {scan.counts.map((count, digit) => (
                                    <button
                                        key={digit}
                                        type='button'
                                        className={`${digit === scan.latest ? 'is-latest ' : ''}${digit === matchDigit ? 'is-selected' : ''}`}
                                        style={{ '--digit-progress': `${pct(count, scan.sample_size)}%` } as React.CSSProperties}
                                        aria-label={`Select digit ${digit}, frequency ${pct(count, scan.sample_size)} percent`}
                                        aria-pressed={digit === matchDigit}
                                        title={`Select digit ${digit} for Matches/Differs analysis`}
                                        onClick={() => setMatchDigit(digit)}
                                    >
                                        <b>{digit}</b>
                                        <span>{pct(count, scan.sample_size)}%</span>
                                    </button>
                                ))}
                            </section>
                            <section className='analysis-tool-page__quadrants'>
                                <AnalysisMetric title='Over / Under Analysis' left={`Over ${overBarrier} ${pct(over, digits.length)}%`} right={`Under ${underBarrier} ${pct(under, digits.length)}%`} leftValue={over} rightValue={under} history={overHistory} streak={`Current streak: ${digitStreak(digit => digit > overBarrier ? scan.latest > overBarrier : digit < underBarrier ? scan.latest < underBarrier : false)}x ${scan.latest > overBarrier ? 'Over' : scan.latest < underBarrier ? 'Under' : 'Neither'}`} control={<div className='analysis-tool-page__threshold-controls'><PredictionSelect label='Over value' value={overBarrier} onChange={setOverBarrier} /><PredictionSelect label='Under value' value={underBarrier} onChange={setUnderBarrier} /></div>} />
                                <AnalysisMetric title='Matches / Differs Analysis' left={`Matches ${matchDigit} ${pct(scan.counts[matchDigit], digits.length)}%`} right={`Differs ${matchDigit} ${pct(digits.length - scan.counts[matchDigit], digits.length)}%`} leftValue={scan.counts[matchDigit]} rightValue={digits.length - scan.counts[matchDigit]} history={matchHistory} streak={`Current streak: ${digitStreak(digit => (digit === matchDigit) === (scan.latest === matchDigit))}x ${scan.latest === matchDigit ? 'Match' : 'Differs'}`} control={<PredictionSelect label='Prediction' value={matchDigit} onChange={setMatchDigit} />} />
                                <AnalysisMetric title='Even / Odd Analysis' left={`Even ${pct(scan.even, digits.length)}%`} right={`Odd ${pct(scan.odd, digits.length)}%`} leftValue={scan.even} rightValue={scan.odd} history={parityHistory} streak={`Current streak: ${digitStreak(digit => digit % 2 === scan.latest % 2)}x ${scan.latest % 2 === 0 ? 'Even' : 'Odd'}`} />
                                <AnalysisMetric title='Rise / Fall Analysis' left={`Rise ${pct(rising, Math.max(1, trend.length))}%`} right={`Fall ${pct(falling, Math.max(1, trend.length))}%`} leftValue={rising} rightValue={falling} history={trendHistory} streak={`Current streak: ${trendStreak(trend[trend.length - 1])}x ${trend[trend.length - 1] || '—'}`} />
                            </section>
                            <p className='analysis-tool-page__footnote'>Live estimates from the latest {scan.sample_size} ticks. Historical frequency does not predict the next tick.</p>
                        </>
                    ) : (
                        <>
                            <section className='analysis-tool-page__price-chart'><div><b>{MARKETS.find(market => market.symbol === symbol)?.label}</b><span>{latestPrice}</span></div><svg viewBox='0 0 100 100' preserveAspectRatio='none' role='img' aria-label='Recent price movement'><polyline points={chartPoints} /></svg></section>
                            <section className='analysis-tool-page__digits' aria-label='Recent last digits'>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} className={digit === scan.latest ? 'is-current' : ''}>{digit}</span>)}</section>
                            <section className='analysis-tool-page__movement'><h2>Digit movement</h2><div>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} style={{ height: `${20 + digit * 8}%` }}><b>{digit}</b></span>)}</div></section>
                            <section className='analysis-tool-page__heatmap'><h2>Digit Heatmap <small>Latest {scan.sample_size} ticks</small></h2><div>{scan.counts.map((count, digit) => <span key={digit}><b style={{ height: `${Math.max(8, pct(count, scan.sample_size) * 4)}%` }}>{count}</b><small>{digit}</small></span>)}</div></section>
                            <section className='analysis-tool-page__summary'><span>Even <b>{pct(scan.even, scan.sample_size)}%</b></span><span>Odd <b>{pct(scan.odd, scan.sample_size)}%</b></span><span>Over 4 <b>{pct(ldpOver, digits.length)}%</b></span><span>Under 5 <b>{pct(ldpUnder, digits.length)}%</b></span></section>
                        </>
                    )}
                    {is_loading && <div className='analysis-tool-page__loading' role='status'><Localize i18n_default_text='Loading live tick data…' /></div>}
                </main>
            )}
        </div>
    );
};

const PredictionSelect = ({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) => (
    <label className='analysis-tool-page__prediction'>{label}<select value={value} onChange={event => onChange(Number(event.target.value))}>{Array.from({ length: 10 }, (_, digit) => <option key={digit} value={digit}>{digit}</option>)}</select></label>
);

const BasicAnalysisTool = ({
    symbol,
    onSymbolChange,
    tradeType,
    onTradeTypeChange,
    overBarrier,
    onOverBarrierChange,
    underBarrier,
    onUnderBarrierChange,
    sampleSize,
    onSampleSizeChange,
    scan,
    digits,
    quotes,
    price,
    isLoading,
    error,
}: {
    symbol: string;
    onSymbolChange: (value: string) => void;
    tradeType: TTradeType;
    onTradeTypeChange: (value: TTradeType) => void;
    overBarrier: number;
    onOverBarrierChange: (value: number) => void;
    underBarrier: number;
    onUnderBarrierChange: (value: number) => void;
    sampleSize: number;
    onSampleSizeChange: (value: number) => void;
    scan: ReturnType<typeof useDigitScan>['scan'];
    digits: number[];
    quotes: string[];
    price: string;
    isLoading: boolean;
    error: string;
}) => {
    const riseCount = quotes.slice(1).filter((quote, index) => Number(quote) >= Number(quotes[index])).length;
    const recentQuotes = quotes.slice(-20);
    const recentDigits = digits.slice(-20);
    const recentOutcomes = tradeType === 'even_odd'
        ? recentDigits.map(digit => ({ label: digit % 2 === 0 ? 'E' : 'O', className: digit % 2 === 0 ? 'is-even' : 'is-odd' }))
        : tradeType === 'over_under'
          ? recentDigits.map(digit => ({ label: digit > overBarrier ? 'O' : digit < underBarrier ? 'U' : '—', className: digit > overBarrier ? 'is-over' : digit < underBarrier ? 'is-under' : '' }))
          : tradeType === 'digit_frequency'
            ? recentDigits.map(digit => ({ label: String(digit), className: `digit-color-${digit}` }))
          : tradeType === 'match_diff'
            ? recentDigits.map(digit => ({ label: digit === scan.latest ? 'M' : 'D', className: digit === scan.latest ? 'is-even' : 'is-odd' }))
            : recentQuotes.slice(1).map((quote, index) => {
                  const is_rise = Number(quote) >= Number(recentQuotes[index]);
                  return { label: is_rise ? 'R' : 'F', className: is_rise ? 'is-even' : 'is-odd' };
              });
    const priceValues = recentQuotes.map(Number).filter(Number.isFinite);
    const priceMin = priceValues.length ? Math.min(...priceValues) : 0;
    const priceMax = priceValues.length ? Math.max(...priceValues) : 0;
    const priceRange = priceMax - priceMin || 1;
    const pricePoints = recentQuotes.map((quote, index) => {
        const x = 2 + (index / Math.max(1, recentQuotes.length - 1)) * 96;
        const y = 26 - ((Number(quote) - priceMin) / priceRange) * 22;
        return { x, y };
    });
    const priceLine = pricePoints.map(point => `${point.x},${point.y}`).join(' ');
    const latestPoint = pricePoints[pricePoints.length - 1];
    const result = tradeType === 'even_odd'
        ? { leftLabel: 'Even', left: scan.even, rightLabel: 'Odd', right: scan.odd }
        : tradeType === 'over_under'
          ? { leftLabel: `Over ${overBarrier}`, left: digits.filter(digit => digit > overBarrier).length, rightLabel: `Under ${underBarrier}`, right: digits.filter(digit => digit < underBarrier).length }
          : tradeType === 'match_diff'
            ? { leftLabel: `Matches ${scan.latest}`, left: scan.counts[scan.latest], rightLabel: `Differs ${scan.latest}`, right: digits.length - scan.counts[scan.latest] }
            : { leftLabel: 'Rise', left: riseCount, rightLabel: 'Fall', right: Math.max(0, quotes.length - 1 - riseCount) };
    return (
        <main className='analysis-tool-page__basic'>
            <section className={`analysis-tool-page__basic-controls${tradeType === 'over_under' ? ' analysis-tool-page__basic-controls--over-under' : ''}`}>
                <label><span>Synthetic Market</span><select value={symbol} onChange={event => onSymbolChange(event.target.value)}>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.label.replace(' Index', '').replace(' (1s)', ' (1s)')}</option>)}</select></label>
                <label><span>Trade Type</span><select value={tradeType} onChange={event => onTradeTypeChange(event.target.value as TTradeType)}><option value='digit_frequency'>Digit Frequency</option><option value='even_odd'>Even/Odd</option><option value='over_under'>Over/Under</option><option value='match_diff'>Matches/Differs</option><option value='rise_fall'>Rise/Fall</option></select></label>
                {tradeType === 'over_under' && <>
                    <label><span>Over Value</span><input aria-label='Over value' type='number' min={0} max={9} step={1} value={overBarrier} onChange={event => onOverBarrierChange(Math.min(9, Math.max(0, Number(event.target.value) || 0)))} /></label>
                    <label><span>Under Value</span><input aria-label='Under value' type='number' min={0} max={9} step={1} value={underBarrier} onChange={event => onUnderBarrierChange(Math.min(9, Math.max(0, Number(event.target.value) || 0)))} /></label>
                </>}
                <label><span>Number of Ticks to Analyze</span><input type='number' min={20} max={1000} step={10} value={sampleSize} onChange={event => onSampleSizeChange(Math.min(1000, Math.max(20, Number(event.target.value) || 20)))} /></label>
            </section>
            <div className='analysis-tool-page__basic-price' aria-live='polite'>{price}</div>
            <section className='analysis-tool-page__basic-ticker' aria-label='Live price movement'>
                <svg viewBox='0 0 100 30' preserveAspectRatio='none' role='img' aria-label='Recent price movement with latest tick marker'>
                    <polyline points={priceLine} />
                    {latestPoint && <circle className='is-live' cx={latestPoint.x} cy={latestPoint.y} r='1.5' />}
                </svg>
                <span>LIVE · latest tick</span>
            </section>
            <section className='analysis-tool-page__basic-digits' aria-label='Last digit distribution'>
                {scan.counts.map((count, digit) => <div key={digit} className={digit === scan.latest ? 'is-latest' : ''} style={{ '--digit-progress': `${pct(count, scan.sample_size)}%` } as React.CSSProperties}><b>{digit}</b><span>{pct(count, scan.sample_size)}%</span>{digit === scan.latest && <i aria-label='Latest digit' />}</div>)}
            </section>
            <section className='analysis-tool-page__basic-history' aria-label='Recent outcomes'>
                {recentOutcomes.map((outcome, index) => <span key={`${index}-${outcome.label}`} className={`${outcome.className}${index === recentOutcomes.length - 1 ? ' is-current' : ''}`} title={`Recent ${tradeType.replace('_', ' ')} outcome: ${outcome.label}`}>{outcome.label}</span>)}
            </section>
            {tradeType === 'digit_frequency' ? (
                <section className='analysis-tool-page__frequency-chart' aria-label='Digit frequency for the selected tick sample'>
                    {scan.counts.map((count, digit) => (
                        <div key={digit} className={`${digit === scan.hottest ? 'is-hottest' : digit === scan.coldest ? 'is-coldest' : ''} digit-color-${digit}`}>
                            <b style={{ height: `${scan.sample_size ? Math.max(4, (count / Math.max(...scan.counts, 1)) * 100) : 4}%` }}>
                                {pct(count, scan.sample_size)}%
                            </b>
                            <span>{digit}</span>
                        </div>
                    ))}
                </section>
            ) : (
                <section className='analysis-tool-page__basic-chart' aria-label={`${result.leftLabel} and ${result.rightLabel} frequency`}>
                    {[{ label: result.leftLabel, count: result.left, color: 'is-first' }, { label: result.rightLabel, count: result.right, color: 'is-second' }].map(item => (
                        <div className='analysis-tool-page__basic-row' key={item.label}><span>{item.label}</span><div><b className={item.color} style={{ width: `${Math.min(100, pct(item.count, digits.length))}%` }}>{pct(item.count, digits.length)}%</b></div></div>
                    ))}
                </section>
            )}
            <p className='analysis-tool-page__footnote'>{error || `Live analysis based on the latest ${scan.sample_size || sampleSize} ticks. Frequencies describe the sample and do not predict future ticks.`}</p>
            <section className='analysis-tool-page__probability-guide' aria-labelledby='analysis-probability-guide-title'>
                <h2 id='analysis-probability-guide-title'>Trading Probability Guide</h2>
                <div className='analysis-tool-page__probability-tables'>
                    <div>
                        <h3>Over Probabilities</h3>
                        <table><tbody>
                            <tr>{[1, 2, 3, 4].map(barrier => <th key={barrier} scope='col'>{barrier}</th>)}</tr>
                            <tr>{['90%', '85%', '70%', '60%'].map((probability, index) => <td key={index}>{probability}</td>)}</tr>
                            <tr>{[5, 6, 7, 8].map(barrier => <th key={barrier} scope='col'>{barrier}</th>)}</tr>
                            <tr>{['55%', '40%', '30%', '25%'].map((probability, index) => <td key={index}>{probability}</td>)}</tr>
                        </tbody></table>
                    </div>
                    <div>
                        <h3>Under Probabilities</h3>
                        <table><tbody>
                            <tr>{[1, 2, 3, 4].map(barrier => <th key={barrier} scope='col'>{barrier}</th>)}</tr>
                            <tr>{['25%', '30%', '40%', '55%'].map((probability, index) => <td key={index}>{probability}</td>)}</tr>
                            <tr>{[5, 6, 7, 8].map(barrier => <th key={barrier} scope='col'>{barrier}</th>)}</tr>
                            <tr>{['60%', '70%', '85%', '90%'].map((probability, index) => <td key={index}>{probability}</td>)}</tr>
                        </tbody></table>
                    </div>
                </div>
                <div className='analysis-tool-page__signal-guide'>
                    <h3>Signal Strength Guide</h3>
                    <table><thead><tr><th scope='col'>Pattern</th><th scope='col'>Even/Odd</th><th scope='col'>Rise/Fall</th></tr></thead>
                        <tbody>
                            <tr><th scope='row'>Strong Signal</th><td>Above 65%</td><td>Above 65%</td></tr>
                            <tr><th scope='row'>Moderate Signal</th><td>55–65%</td><td>55–65%</td></tr>
                            <tr><th scope='row'>Weak Signal</th><td>Below 55%</td><td>Below 55%</td></tr>
                        </tbody>
                    </table>
                </div>
                <p>Use probability patterns as historical context only. They do not predict future outcomes or guarantee a profitable trade.</p>
            </section>
            {isLoading && <div className='analysis-tool-page__loading' role='status'><Localize i18n_default_text='Loading live tick data…' /></div>}
        </main>
    );
};

const AnalysisMetric = ({
    title,
    left,
    right,
    leftValue,
    rightValue,
    history,
    streak,
    control,
}: {
    title: string;
    left: string;
    right: string;
    leftValue: number;
    rightValue: number;
    history: Array<{ label: string; won: boolean }>;
    streak: string;
    control?: React.ReactNode;
}) => {
    const total = Math.max(1, leftValue + rightValue);
    const leftWidth = (leftValue / total) * 100;
    return (
        <article className='analysis-tool-page__metric'>
            <header><h2>{title}</h2>{control}<small>{streak}</small></header>
            <div className='analysis-tool-page__metric-history' aria-label={`${title} recent outcomes`}>
                {history.map((outcome, index) => <span key={`${index}-${outcome.label}`} className={outcome.won ? 'is-win' : 'is-loss'}>{outcome.label}</span>)}
            </div>
            <div className='analysis-tool-page__metric-bar'><span style={{ width: `${leftWidth}%` }}>{left}</span><span style={{ width: `${100 - leftWidth}%` }}>{right}</span></div>
        </article>
    );
};

export default AnalysisViews;
