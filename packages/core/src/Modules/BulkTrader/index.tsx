import React from 'react';

import { useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';

import { useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';
import useAIDigitScan, { TSampleSize } from '../Analyser/use-ai-digit-scan';
import { lastDigitFromQuote } from '../Analyser/digit-scan';

import './bulk-trader.scss';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
];

const TRADE_TYPES = [
    { id: 'evenodd', label: 'Even/Odd', outcomes: [{ label: 'Even', type: 'DIGITEVEN' }, { label: 'Odd', type: 'DIGITODD' }] },
    { id: 'overunder', label: 'Over/Under', outcomes: [{ label: 'Over', type: 'DIGITOVER' }, { label: 'Under', type: 'DIGITUNDER' }] },
    { id: 'matchdiff', label: 'Matches/Differs', outcomes: [{ label: 'Matches', type: 'DIGITMATCH' }, { label: 'Differs', type: 'DIGITDIFF' }] },
] as const;

type TProposal = { id: string; payout?: number; ask_price?: number; spot?: number };
type TProposalResponse = { proposal?: TProposal; error?: { message?: string } };

const BulkTrader = () => {
    const WS = useWS();
    const { client } = useStore();
    const { formatAmount } = useDisplayMoney();
    const [symbol, setSymbol] = React.useState(MARKETS[0].symbol);
    const [trade_type, setTradeType] = React.useState<(typeof TRADE_TYPES)[number]['id']>('evenodd');
    const [sample_ticks, setSampleTicks] = React.useState('120');
    const [ticks, setTicks] = React.useState('1');
    const [stake, setStake] = React.useState('0.5');
    const [trade_count, setTradeCount] = React.useState('1');
    const [barrier, setBarrier] = React.useState('4');
    const [selected_outcome, setSelectedOutcome] = React.useState('');
    const [is_auto_settings_open, setIsAutoSettingsOpen] = React.useState(false);
    const [quote_map, setQuoteMap] = React.useState<Record<string, TProposal>>({});
    const [quote_error, setQuoteError] = React.useState('');
    const [is_trading, setIsTrading] = React.useState(false);
    const sample_size = Math.max(100, Math.min(5000, Math.floor(Number(sample_ticks) || 120))) as TSampleSize;
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, sample_size);

    const selected_trade = TRADE_TYPES.find(item => item.id === trade_type) || TRADE_TYPES[0];
    const amount = Math.max(0.35, Number(stake) || 0.5);
    const count = Math.max(1, Math.min(100, Math.floor(Number(trade_count) || 1)));
    const total_stake = amount * count;
    const latest_quote = quotes[quotes.length - 1];
    const latest_digits = quotes.slice(-8).map(quote => lastDigitFromQuote(quote, quote_precision));
    const probabilities: Record<string, number> = trade_type === 'evenodd'
        ? { DIGITEVEN: scan.evenProbability * 100, DIGITODD: scan.oddProbability * 100 }
        : trade_type === 'overunder'
          ? {
                DIGITOVER: scan.sample_size ? scan.counts.slice(Number(barrier) + 1).reduce((sum, value) => sum + value, 0) / scan.sample_size * 100 : 0,
                DIGITUNDER: scan.sample_size ? scan.counts.slice(0, Number(barrier)).reduce((sum, value) => sum + value, 0) / scan.sample_size * 100 : 0,
            }
          : {
                DIGITMATCH: scan.sample_size ? (scan.counts[Number(barrier)] || 0) / scan.sample_size * 100 : 0,
                DIGITDIFF: scan.sample_size ? 100 - (scan.counts[Number(barrier)] || 0) / Math.max(1, scan.sample_size) * 100 : 0,
            };

    React.useEffect(() => {
        let is_mounted = true;
        let sequence = 0;
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const request_quotes = async () => {
            if (typeof socket?.send !== 'function') {
                setQuoteError('Connect to Deriv to load live payouts.');
                setQuoteMap({});
                return;
            }
            const current_sequence = ++sequence;
            setQuoteError('');
            const responses = await Promise.all(selected_trade.outcomes.map(async outcome => {
                const response = await socket.send({
                    proposal: 1,
                    amount,
                    basis: 'stake',
                    contract_type: outcome.type,
                    currency: client.currency || 'USD',
                    duration: Math.max(1, Math.floor(Number(ticks) || 1)),
                    duration_unit: 't',
                    underlying_symbol: symbol,
                    ...(['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH', 'DIGITDIFF'].includes(outcome.type) && { barrier }),
                }) as TProposalResponse;
                if (response?.error) throw new Error(response.error.message || `Could not quote ${outcome.label}.`);
                if (!response?.proposal) throw new Error(`No live payout quote for ${outcome.label}.`);
                return [outcome.type, response.proposal] as const;
            }));
            if (is_mounted && current_sequence === sequence) {
                setQuoteMap(Object.fromEntries(responses));
            }
        };
        const timer = window.setTimeout(() => {
            void request_quotes().catch(reason => {
                if (is_mounted) {
                    setQuoteMap({});
                    setQuoteError(reason instanceof Error ? reason.message : 'Live payout quotes are unavailable.');
                }
            });
        }, 250);
        return () => {
            is_mounted = false;
            window.clearTimeout(timer);
            sequence += 1;
        };
    }, [WS, amount, barrier, client.currency, selected_trade, symbol, ticks]);

    const reset = () => {
        setSymbol(MARKETS[0].symbol);
        setTradeType('evenodd');
        setSampleTicks('120');
        setTicks('1');
        setStake('0.5');
        setTradeCount('1');
        setBarrier('4');
        setSelectedOutcome('');
    };

    const execute_bulk_trades = async (report?: (status: string, is_error?: boolean) => void) => {
        if (is_trading) return;
        if (!selected_outcome) { report?.('Choose Even/Odd or another outcome first.', true); return; }
        if (!client.is_logged_in) { report?.('Log in to Deriv before placing a trade.', true); return; }
        const socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        if (typeof socket?.buy !== 'function' || typeof socket?.send !== 'function') { report?.('Deriv trading connection is unavailable. Reconnect and try again.', true); return; }
        const proposal = quote_map[selected_outcome];
        if (!proposal?.id || !proposal.ask_price) { report?.('Waiting for a valid live quote. Try again when the payout appears.', true); return; }
        if (count > 1 && !window.confirm(`Place ${count} ${selected_trade.label} trades at ${formatAmount(amount, client.currency || 'USD')} each (planned total ${formatAmount(total_stake, client.currency || 'USD')})?`)) {
            report?.('Bulk trade cancelled.'); return;
        }
        setIsTrading(true);
        let placed = 0;
        report?.(`Placing trade 1 of ${count}…`);
        try {
            for (let index = 0; index < count; index += 1) {
                const quote_response = await socket.send({
                    proposal: 1, amount, basis: 'stake', contract_type: selected_outcome,
                    currency: client.currency || 'USD', duration: Math.max(1, Math.floor(Number(ticks) || 1)),
                    duration_unit: 't', underlying_symbol: symbol,
                    ...(['DIGITOVER', 'DIGITUNDER', 'DIGITMATCH', 'DIGITDIFF'].includes(selected_outcome) && { barrier }),
                }) as TProposalResponse;
                const fresh_proposal = quote_response?.proposal;
                if (quote_response?.error || !fresh_proposal?.id) throw new Error(quote_response?.error?.message || 'Could not get a fresh Deriv proposal.');
                const purchase = await socket.buy({ proposal_id: fresh_proposal.id, price: fresh_proposal.ask_price });
                if (purchase?.error || !purchase?.buy) throw new Error(purchase?.error?.message || 'Deriv did not accept the purchase.');
                placed += 1;
                report?.(placed < count ? `Trade ${placed} of ${count} placed…` : `${placed} ${selected_trade.label} trade${placed === 1 ? '' : 's'} placed.`);
            }
        } catch (error) {
            report?.(`${placed} of ${count} trades placed. ${error instanceof Error ? error.message : 'Trade failed.'}`, true);
        } finally { setIsTrading(false); }
    };

    React.useEffect(() => {
        const on_trade_command = (event: Event) => {
            const { command, report } = (event as CustomEvent<{ command: string; report?: (status: string, is_error?: boolean) => void }>).detail || {};
            if (command === 'run') void execute_bulk_trades(report);
            else report?.(is_trading ? 'Bulk trades cannot be stopped after purchase; open contracts are managed in Deriv.' : 'No bulk trade is running.', is_trading);
        };
        window.addEventListener('deriv-page-trade-command', on_trade_command);
        return () => window.removeEventListener('deriv-page-trade-command', on_trade_command);
    });

    return (
        <main className='bulk-trader' aria-label='Bulk Trader'>
            <section className='bulk-trader__workspace'>
                <div className='bulk-trader__top-controls'>
                    <label className='bulk-trader__field'><small>Market</small><select value={symbol} onChange={event => setSymbol(event.target.value)}>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}</select></label>
                    <button className='bulk-trader__refresh' type='button' onClick={reset} aria-label='Reset bulk trader settings' title='Reset settings'>↻</button>
                    <label className='bulk-trader__field'><small>Trade type</small><select value={trade_type} onChange={event => { setTradeType(event.target.value as typeof trade_type); setSelectedOutcome(''); }}>
                        {TRADE_TYPES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select></label>
                </div>

                <label className='bulk-trader__ticks'><small>Number of ticks</small><input type='number' min='100' max='5000' step='20' value={sample_ticks} onChange={event => setSampleTicks(event.target.value)} /></label>

                <section className='bulk-trader__market-readout' aria-live='polite'>
                    <small>{is_loading ? 'Loading market' : error || connection_status === 'disconnected' ? 'Market status' : 'Current tick'}</small>
                    <strong>{latest_quote === undefined ? '—' : latest_quote.toFixed(quote_precision ?? 2)}</strong>
                    {error && <span className='is-error'>{error}</span>}
                </section>

                <section className='bulk-trader__digit-card' aria-label='Digit frequency over the latest ticks'>
                    {scan.counts.map((value, digit) => {
                        const percent = scan.sample_size ? value / scan.sample_size * 100 : 0;
                        return <div key={digit} className={`bulk-trader__digit${digit === scan.latest && scan.sample_size ? ' is-latest' : ''}`} style={{ '--frequency': `${percent}%` } as React.CSSProperties}>
                            <span>{digit}</span><small>{percent.toFixed(2)}%</small>
                        </div>;
                    })}
                </section>

                <section className='bulk-trader__recent-digits' aria-label='Recent last digits'>
                    <div>{latest_digits.map((digit, index) => <span key={`${index}-${digit}`} className={index === latest_digits.length - 1 ? 'is-current' : ''}>{digit}</span>)}</div>
                    {latest_digits.length > 0 && <i style={{ left: `${((latest_digits.length - 0.5) / 8) * 100}%` }} />}
                </section>

                <div className='bulk-trader__parameters'>
                    <label className='bulk-trader__field'><small>Ticks</small><input type='number' min='1' max='1000' value={ticks} onChange={event => setTicks(event.target.value)} /></label>
                    <label className='bulk-trader__field'><small>Stake ({client.currency || 'USD'})</small><input type='number' min='0.35' step='0.01' value={stake} onChange={event => setStake(event.target.value)} /></label>
                    <label className='bulk-trader__field'><small>No. of bulk trades</small><input type='number' min='1' max='100' step='1' value={trade_count} onChange={event => setTradeCount(event.target.value)} /></label>
                </div>

                {trade_type !== 'evenodd' && <label className='bulk-trader__barrier'><small>{trade_type === 'overunder' ? 'Prediction barrier' : 'Prediction digit'}</small><select value={barrier} onChange={event => setBarrier(event.target.value)}>{Array.from({ length: 10 }, (_, digit) => <option key={digit} value={digit}>{digit}</option>)}</select></label>}

                <div className='bulk-trader__auto-row'>
                    <span>{quote_error || (is_auto_settings_open ? 'Review the batch settings' : 'Payouts update from live quotes')}</span>
                    <button type='button' className={is_auto_settings_open ? 'is-open' : ''} aria-expanded={is_auto_settings_open} onClick={() => setIsAutoSettingsOpen(value => !value)}><span aria-hidden='true'>⚙</span> Auto trader</button>
                </div>
                {is_auto_settings_open && <section className='bulk-trader__auto-settings'>
                    <strong>Batch configuration</strong>
                    <span>{selected_trade.label} · {count} trades · {ticks} tick{Number(ticks) === 1 ? '' : 's'} per contract</span>
                    <small>Stake per trade: {formatAmount(amount, client.currency || 'USD')} · total planned stake: {formatAmount(total_stake, client.currency || 'USD')}</small>
                </section>}

                <section className='bulk-trader__outcomes' aria-label={`${selected_trade.label} trade options`}>
                    {selected_trade.outcomes.map((outcome, index) => {
                        const payout = quote_map[outcome.type]?.payout;
                        const percent = probabilities[outcome.type] || 0;
                        return <button key={outcome.type} type='button' className={`bulk-trader__outcome bulk-trader__outcome--${index === 0 ? 'left' : 'right'}${selected_outcome === outcome.type ? ' is-selected' : ''}`} onClick={() => setSelectedOutcome(outcome.type)}>
                            <span className='bulk-trader__outcome-heading'><b>{outcome.label}</b><strong>{payout === undefined ? '—' : formatAmount(payout, client.currency || 'USD')}</strong></span>
                            <span className='bulk-trader__outcome-bar'><i style={{ width: `${Math.max(2, percent)}%` }} /><b>{percent.toFixed(2)}%</b></span>
                            <small>Estimated from {scan.sample_size.toLocaleString()} ticks</small>
                        </button>;
                    })}
                </section>

                <footer className='bulk-trader__footer-stats'>
                    <div><small>Sample size</small><strong>{scan.sample_size.toLocaleString()}</strong></div>
                    <div><small>{selected_trade.outcomes[0].label} probability</small><strong>{(probabilities[selected_trade.outcomes[0].type] || 0).toFixed(2)}%</strong></div>
                    <div><small>Planned trades</small><strong>{count}</strong></div>
                    <div><small>Planned stake</small><strong>{formatAmount(total_stake, client.currency || 'USD')}</strong></div>
                </footer>
            </section>
        </main>
    );
};

export default BulkTrader;
