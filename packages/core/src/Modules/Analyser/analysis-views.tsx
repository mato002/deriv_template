import React from 'react';

import { Localize } from '@deriv-com/translations';

import { lastDigitFromQuote, pct } from './digit-scan';
import useDigitScan from './use-digit-scan';

type TView = 'analysis' | 'dcircles' | 'ldp';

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
    const { scan, quotes, is_loading, error } = useDigitScan(symbol, 4, 0);
    const digits = React.useMemo(() => quotes.map(quote => lastDigitFromQuote(quote)), [quotes]);
    const latestPrice = quotes.length ? Number(quotes[quotes.length - 1]).toFixed(2) : '—';
    const streak = (matches: (digit: number) => boolean) => {
        let count = 0;
        for (let index = digits.length - 1; index >= 0 && matches(digits[index]); index--) count++;
        return count;
    };
    const over = digits.filter(digit => digit > 4).length;
    const under = digits.length - over;
    const rising = quotes.length > 1 ? quotes.slice(1).filter((quote, i) => Number(quote) >= Number(quotes[i])).length : 0;
    const falling = Math.max(0, quotes.length - 1 - rising);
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
                    ['dcircles', 'DCircles'],
                    ['ldp', 'LDP Analyzer'],
                ] as const).map(([id, label]) => (
                    <button key={id} type='button' role='tab' aria-selected={view === id} onClick={() => setView(id)}>
                        {label}
                    </button>
                ))}
            </nav>
            {view === 'analysis' ? analysisTool : (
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
                        <label>Ticks<input value={scan.sample_size} readOnly aria-label='Ticks analyzed' /></label>
                        <div className='analysis-tool-page__price'>Price <strong>{latestPrice}</strong></div>
                        {error && <span role='status'>{error}</span>}
                    </section>
                    {view === 'dcircles' ? (
                        <>
                            <section className='analysis-tool-page__circles' aria-label='Last digit percentages'>
                                {scan.counts.map((count, digit) => <div key={digit} className={digit === scan.latest ? 'is-latest' : ''}><b>{digit}</b><span>{pct(count, scan.sample_size)}%</span></div>)}
                            </section>
                            <section className='analysis-tool-page__tick-strip' aria-label='Recent last digits'>
                                {digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} className={digit % 2 ? 'is-odd' : 'is-even'}>{digit % 2 ? 'O' : 'E'}</span>)}
                            </section>
                            <section className='analysis-tool-page__quadrants'>
                                <AnalysisMetric title='Over / Under' left={`Over 4 ${pct(over, digits.length)}%`} right={`Under 5 ${pct(under, digits.length)}%`} leftValue={over} rightValue={under} />
                                <AnalysisMetric title='Matches / Differs' left={`Matches ${scan.latest} ${pct(scan.counts[scan.latest], digits.length)}%`} right={`Differs ${scan.latest} ${pct(digits.length - scan.counts[scan.latest], digits.length)}%`} leftValue={scan.counts[scan.latest]} rightValue={digits.length - scan.counts[scan.latest]} />
                                <AnalysisMetric title='Even / Odd' left={`Even ${pct(scan.even, digits.length)}%`} right={`Odd ${pct(scan.odd, digits.length)}%`} leftValue={scan.even} rightValue={scan.odd} />
                                <AnalysisMetric title='Rise / Fall' left={`Rise ${pct(rising, Math.max(1, digits.length - 1))}%`} right={`Fall ${pct(falling, Math.max(1, digits.length - 1))}%`} leftValue={rising} rightValue={falling} />
                            </section>
                            <p className='analysis-tool-page__footnote'>Live estimates from the latest {scan.sample_size} ticks. Historical frequency does not predict the next tick.</p>
                        </>
                    ) : (
                        <>
                            <section className='analysis-tool-page__price-chart'><div><b>{MARKETS.find(market => market.symbol === symbol)?.label}</b><span>{latestPrice}</span></div><svg viewBox='0 0 100 100' preserveAspectRatio='none' role='img' aria-label='Recent price movement'><polyline points={chartPoints} /></svg></section>
                            <section className='analysis-tool-page__digits' aria-label='Recent last digits'>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} className={digit === scan.latest ? 'is-current' : ''}>{digit}</span>)}</section>
                            <section className='analysis-tool-page__movement'><h2>Digit movement</h2><div>{digits.slice(-20).map((digit, index) => <span key={`${index}-${digit}`} style={{ height: `${20 + digit * 8}%` }}><b>{digit}</b></span>)}</div></section>
                            <section className='analysis-tool-page__heatmap'><h2>Digit Heatmap <small>Latest {scan.sample_size} ticks</small></h2><div>{scan.counts.map((count, digit) => <span key={digit}><b style={{ height: `${Math.max(8, pct(count, scan.sample_size) * 4)}%` }}>{count}</b><small>{digit}</small></span>)}</div></section>
                            <section className='analysis-tool-page__summary'><span>Even <b>{pct(scan.even, scan.sample_size)}%</b></span><span>Odd <b>{pct(scan.odd, scan.sample_size)}%</b></span><span>Over 4 <b>{pct(over, digits.length)}%</b></span><span>Under 5 <b>{pct(under, digits.length)}%</b></span></section>
                        </>
                    )}
                    {is_loading && <div className='analysis-tool-page__loading' role='status'><Localize i18n_default_text='Loading live tick data…' /></div>}
                </main>
            )}
        </div>
    );
};

const AnalysisMetric = ({ title, left, right, leftValue, rightValue }: { title: string; left: string; right: string; leftValue: number; rightValue: number }) => {
    const total = Math.max(1, leftValue + rightValue);
    const leftWidth = (leftValue / total) * 100;
    return <article><h2>{title}</h2><div className='analysis-tool-page__metric-bar'><span style={{ width: `${leftWidth}%` }}>{left}</span><span style={{ width: `${100 - leftWidth}%` }}>{right}</span></div></article>;
};

export default AnalysisViews;
