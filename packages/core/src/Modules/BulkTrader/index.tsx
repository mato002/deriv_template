import React from 'react';
import { useStore } from '@deriv/stores';

import { useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';
import useAIDigitScan from '../Analyser/use-ai-digit-scan';

import './bulk-trader.scss';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
];

const BulkTrader = () => {
    const { client } = useStore();
    const { formatAmount } = useDisplayMoney();
    const [symbol, setSymbol] = React.useState(MARKETS[0].symbol);
    const [stake, setStake] = React.useState('1');
    const [tradeCount, setTradeCount] = React.useState('10');
    const [direction, setDirection] = React.useState<'over' | 'under'>('over');
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, 1000);
    const totalStake = Math.max(0, Number(stake) || 0) * Math.max(0, Number(tradeCount) || 0);
    const lastDigits = quotes.slice(-10).map(quote => {
        const formatted = Number(quote).toFixed(quote_precision ?? 2).replace('.', '');
        return Number(formatted.slice(-1));
    });

    return (
        <main className='bulk-trader'>
            <section className='bulk-trader__workspace'>
                <header>
                    <h1>Bulk Trader</h1>
                    <p>Review the live market and configure an Over/Under batch.</p>
                </header>
                <div className='bulk-trader__market-row'>
                    <label className='bulk-trader__field'>
                        <small>Market</small>
                        <select value={symbol} onChange={event => setSymbol(event.target.value)}>
                            {MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}
                        </select>
                    </label>
                    <div className='bulk-trader__field'><small>Account</small><strong>{client.loginid || 'Log in to connect an account'}</strong></div>
                    <div className='bulk-trader__field'><small>Connection</small><strong>{error || connection_status || (is_loading ? 'Loading market…' : 'Connected')}</strong></div>
                </div>
                <div className='bulk-trader__current-tick'>
                    <small>Latest digit</small>
                    <strong>{scan.sample_size ? scan.latest : '—'}</strong>
                    <span>{MARKETS.find(market => market.symbol === symbol)?.name}</span>
                </div>
                <section className='bulk-trader__digit-card' aria-label='Last digit frequency'>
                    {scan.counts.map((count, digit) => {
                        const percent = scan.sample_size ? (count / scan.sample_size) * 100 : 0;
                        return <div key={digit} className={`bulk-trader__digit${digit === scan.latest ? ' is-latest' : ''}`} style={{ '--frequency': `${percent}%` } as React.CSSProperties}>
                            <span>{digit}</span><small>{percent.toFixed(1)}%</small>
                        </div>;
                    })}
                </section>
                <div className='bulk-trader__latest-digits' aria-label='Recent digits'>
                    {lastDigits.map((digit, index) => <span key={`${index}-${digit}`} className={digit <= 4 ? 'is-under' : ''}>{digit}</span>)}
                </div>
                <div className='bulk-trader__parameters'>
                    <label className='bulk-trader__field'><small>Stake per trade ({client.currency || 'USD'})</small><input type='number' min='0.35' step='0.01' value={stake} onChange={event => setStake(event.target.value)} /></label>
                    <label className='bulk-trader__field'><small>Number of trades</small><input type='number' min='1' max='100' step='1' value={tradeCount} onChange={event => setTradeCount(event.target.value)} /></label>
                    <label className='bulk-trader__field'><small>Prediction barrier</small><select defaultValue='4'><option value='3'>3</option><option value='4'>4</option><option value='5'>5</option><option value='6'>6</option></select></label>
                </div>
                <div className='bulk-trader__direction'>
                    <button type='button' className={direction === 'over' ? 'is-selected' : ''} onClick={() => setDirection('over')}><strong>Over</strong><span>Predict above barrier</span></button>
                    <button type='button' className={direction === 'under' ? 'is-selected' : ''} onClick={() => setDirection('under')}><strong>Under</strong><span>Predict below barrier</span></button>
                </div>
                <div className='bulk-trader__quick-stats'>
                    <div><small>Sample size</small><strong>{scan.sample_size.toLocaleString()}</strong></div>
                    <div><small>Sample direction</small><strong>{direction === 'over' ? `${scan.sample_size ? (scan.over / scan.sample_size * 100).toFixed(1) : '0.0'}% Over` : `${scan.sample_size ? (scan.under / scan.sample_size * 100).toFixed(1) : '0.0'}% Under`}</strong></div>
                    <div><small>Planned trades</small><strong>{Math.max(0, Number(tradeCount) || 0)}</strong></div>
                    <div><small>Planned stake</small><strong>{formatAmount(totalStake, client.currency || 'USD')}</strong></div>
                </div>
            </section>
            <aside className='bulk-trader__summary'>
                <nav className='bulk-trader__tabs'><button type='button' className='is-active'>Overview</button><button type='button'>Activity</button><button type='button'>Results</button></nav>
                <div className='bulk-trader__activity'><p className='bulk-trader__empty'>Choose your market and batch settings. Review your total planned stake before starting a session.</p></div>
                <div className='bulk-trader__summary-footer'>
                    <div><strong>Market</strong><span>{symbol}</span></div>
                    <div><strong>Direction</strong><span>{direction.toUpperCase()}</span></div>
                    <div><strong>Planned stake</strong><span>{formatAmount(totalStake, client.currency || 'USD')}</span></div>
                </div>
                <button type='button' className='bulk-trader__reset' onClick={() => { setStake('1'); setTradeCount('10'); setDirection('over'); }}>Reset settings</button>
            </aside>
        </main>
    );
};

export default BulkTrader;
