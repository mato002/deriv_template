import React from 'react';

import { redirectToLogin, useWS } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

import { useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';

import './hedging-tool.scss';

type TSide = 'over' | 'under';
type TProposal = { proposal?: { id: string; ask_price: number; payout: number; spot?: number }; error?: { message: string } };
type TContractUpdate = {
    proposal_open_contract?: { is_sold?: number; status?: string; profit?: number; entry_tick?: number | string; exit_tick?: number | string };
    error?: { message?: string };
};

const MARKETS = [
    { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
];

const HedgingTool = observer(() => {
    const WS = useWS();
    const { client, common } = useStore();
    const { formatAmount } = useDisplayMoney();
    const [version, setVersion] = React.useState<'v2' | 'v1'>('v2');
    const [symbol, setSymbol] = React.useState('1HZ50V');
    const [overBarrier, setOverBarrier] = React.useState(5);
    const [underBarrier, setUnderBarrier] = React.useState(4);
    const [stakeA, setStakeA] = React.useState(1);
    const [stakeB, setStakeB] = React.useState(1);
    const [duration, setDuration] = React.useState(1);
    const [targetProfit, setTargetProfit] = React.useState(100);
    const [stopLoss, setStopLoss] = React.useState(100);
    const [martingale, setMartingale] = React.useState(false);
    const [multiplier, setMultiplier] = React.useState(2);
    const [price, setPrice] = React.useState<number | null>(null);
    const [quotes, setQuotes] = React.useState<{ a?: TProposal['proposal']; b?: TProposal['proposal'] }>({});
    const [quoteError, setQuoteError] = React.useState('');
    const [isQuoting, setIsQuoting] = React.useState(true);
    const [isRunning, setIsRunning] = React.useState(false);
    const [message, setMessage] = React.useState('');
    const [settledPairs, setSettledPairs] = React.useState(0);
    const [sessionProfit, setSessionProfit] = React.useState(0);
    const [martingaleStep, setMartingaleStep] = React.useState(0);
    const stopRequested = React.useRef(false);
    const mounted = React.useRef(true);
    const quoteSequence = React.useRef(0);

    React.useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            stopRequested.current = true;
        };
    }, []);

    React.useEffect(() => {
        if (typeof WS?.subscribeTicksHistory !== 'function') return undefined;
        const subscriber = WS.subscribeTicksHistory(
            { ticks_history: symbol, adjust_start_time: 1, count: 1, end: 'latest', style: 'ticks', subscribe: 1 },
            (response: { tick?: { quote?: number | string } }) => {
                const quote = Number(response?.tick?.quote);
                if (Number.isFinite(quote)) setPrice(quote);
            }
        );
        return () => subscriber?.unsubscribe?.();
    }, [WS, symbol]);

    const proposalFor = React.useCallback(async (side: TSide, barrier: number, amount: number) => {
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        if (typeof socket?.send !== 'function') throw new Error('The Deriv WebSocket is not ready. Reconnect and try again.');
        const response = (await socket.send({
            proposal: 1,
            amount,
            basis: 'stake',
            contract_type: side === 'over' ? 'DIGITOVER' : 'DIGITUNDER',
            currency: client.currency || 'USD',
            duration,
            duration_unit: 't',
            symbol,
            barrier: String(barrier),
        })) as TProposal;
        if (response?.error || !response?.proposal) throw new Error(response?.error?.message || `Could not quote ${side.toUpperCase()} ${barrier}.`);
        return response.proposal;
    }, [WS, client.currency, duration, symbol]);

    React.useEffect(() => {
        const sequence = ++quoteSequence.current;
        setIsQuoting(true);
        const timer = window.setTimeout(async () => {
            setQuoteError('');
            try {
                const [a, b] = await Promise.all([
                    proposalFor('over', overBarrier, stakeA),
                    proposalFor('under', underBarrier, stakeB),
                ]);
                if (sequence === quoteSequence.current) setQuotes({ a, b });
            } catch (error) {
                if (sequence === quoteSequence.current) {
                    setQuotes({});
                    setQuoteError(error instanceof Error ? error.message : 'Live proposal quotes are unavailable.');
                }
            } finally {
                if (sequence === quoteSequence.current) setIsQuoting(false);
            }
        }, 250);
        return () => window.clearTimeout(timer);
    }, [proposalFor, overBarrier, underBarrier, stakeA, stakeB]);

    const subscribeContract = React.useCallback((contractId: number) => new Promise<number>((resolve, reject) => {
        const socket = typeof WS?.subscribeProposalOpenContract === 'function' ? WS : WS?.authorized;
        if (typeof socket?.subscribeProposalOpenContract !== 'function') {
            reject(new Error('Deriv contract updates are unavailable. Check your connection and open positions in Deriv.'));
            return;
        }
        let settled = false;
        let subscriber: { unsubscribe?: () => void } | undefined;
        subscriber = socket.subscribeProposalOpenContract(contractId, (response: TContractUpdate) => {
            if (response?.error) {
                if (!settled) { settled = true; reject(new Error(response.error.message || 'Could not monitor the contract.')); }
                return;
            }
            const contract = response?.proposal_open_contract;
            if (!contract) return;
            if (!settled && (contract.is_sold || ['won', 'lost', 'sold'].includes(contract.status || ''))) {
                settled = true;
                subscriber?.unsubscribe?.();
                resolve(Number(contract.profit || 0));
            }
        });
    }), [WS]);

    const buyProposal = React.useCallback(async (proposal: NonNullable<TProposal['proposal']>) => {
        const socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        if (typeof socket?.buy !== 'function') throw new Error('This Deriv connection cannot buy contracts.');
        const response = await socket.buy({ proposal_id: proposal.id, price: proposal.ask_price });
        if (response?.error || !response?.buy) throw new Error(response?.error?.message || 'Deriv did not accept the purchase.');
        return response.buy as { contract_id: number; transaction_id?: number; buy_price?: number };
    }, [WS]);

    const executePair = React.useCallback(async (amountA: number, amountB: number) => {
        const [proposalA, proposalB] = await Promise.all([
            proposalFor('over', overBarrier, amountA),
            proposalFor('under', underBarrier, amountB),
        ]);
        const buyA = await buyProposal(proposalA);
        let buyB: Awaited<ReturnType<typeof buyProposal>>;
        try {
            buyB = await buyProposal(proposalB);
        } catch (error) {
            // The first contract is already live. Keep monitoring it and report the unpaired exposure.
            void subscribeContract(buyA.contract_id).catch(monitorError => mounted.current && setMessage(monitorError instanceof Error ? monitorError.message : 'First contract remains open.'));
            throw new Error(`Contract A (${buyA.contract_id}) was purchased, but Contract B failed: ${error instanceof Error ? error.message : 'purchase failed'}. Contract A remains open and is being tracked in Deriv's transaction panel.`);
        }
        const [profitA, profitB] = await Promise.all([
            subscribeContract(buyA.contract_id),
            subscribeContract(buyB.contract_id),
        ]);
        return { profitA, profitB, net: profitA + profitB };
    }, [buyProposal, overBarrier, proposalFor, subscribeContract, symbol, underBarrier]);

    const start = async (continuous: boolean, report?: (status: string, is_error?: boolean) => void) => {
        if (isRunning) { report?.('A hedge is already running.', true); return; }
        if (!client.is_logged_in) {
            report?.('Redirecting to Deriv login…');
            await redirectToLogin(common.current_language);
            return;
        }
        if (!WS) { setMessage('Deriv is not connected yet. Reconnect before placing a hedge.'); report?.('Deriv is not connected.', true); return; }
        if (overBarrier < 0 || overBarrier > 8 || underBarrier < 1 || underBarrier > 9 || stakeA <= 0 || stakeB <= 0 || duration < 1 || duration > 1000) {
            setMessage('Choose valid barriers (Over 0–8, Under 1–9), positive stakes, and a duration of at least one.');
            report?.('Review the hedge settings before running.', true);
            return;
        }
        if (!quotes.a || !quotes.b) { setMessage('Wait for both live Deriv quotes before executing.'); report?.('Waiting for both live Deriv quotes.', true); return; }
        stopRequested.current = false;
        setIsRunning(true);
        setMessage(continuous ? 'Continuous hedge started. Stop takes effect after the current pair settles.' : 'Purchasing both contracts…');
        report?.('Submitting both hedge contracts…');
        setSessionProfit(0);
        setSettledPairs(0);
        setMartingaleStep(0);
        let realized = 0;
        let step = 0;
        try {
            do {
                const factor = martingale && continuous ? multiplier ** step : 1;
                const result = await executePair(stakeA * factor, stakeB * factor);
                realized += result.net;
                if (mounted.current) { setSessionProfit(realized); setSettledPairs(previous => previous + 1); }
                if (martingale && continuous) {
                    step = result.profitA < 0 && result.profitB < 0 ? step + 1 : 0;
                    if (mounted.current) setMartingaleStep(step);
                }
                if (!continuous) break;
                if (realized >= targetProfit) { setMessage(`Target profit reached: ${formatAmount(realized, client.currency || 'USD')}.`); break; }
                if (realized <= -stopLoss) { setMessage(`Stop loss reached: ${formatAmount(realized, client.currency || 'USD')}.`); break; }
                if (stopRequested.current) { setMessage('Stopped after the current hedge settled.'); break; }
            } while (!stopRequested.current);
            if (!continuous) { setMessage('Both contracts settled. Results are shown in the trade list.'); report?.('Both hedge contracts settled.'); }
        } catch (error) {
            const error_message = error instanceof Error ? error.message : 'Hedge execution failed.';
            setMessage(error_message);
            report?.(error_message, true);
        } finally {
            if (mounted.current) setIsRunning(false);
        }
    };

    React.useEffect(() => {
        const on_trade_command = (event: Event) => {
            const { command, report } = (event as CustomEvent<{ command: string; report?: (status: string, is_error?: boolean) => void }>).detail || {};
            if (command === 'run') {
                if (version === 'v2') void start(false, report);
                else report?.('Use the Hedging V1 Execute hedge button for this legacy layout.', true);
            } else if (isRunning) {
                stopRequested.current = true;
                setMessage('Stop requested. Current contracts will settle first.');
                report?.('Stop requested. Current hedge will settle.');
            } else report?.('No hedge is running.', true);
        };
        window.addEventListener('deriv-page-trade-command', on_trade_command);
        return () => window.removeEventListener('deriv-page-trade-command', on_trade_command);
    });

    const money = (value?: number) => value == null ? '—' : formatAmount(value, client.currency || 'USD');
    const totalStake = stakeA + stakeB;

    return (
        <main className={`hedging-tool hedging-tool--${version}`} data-testid='dt_hedging_tool'>
            <nav className='hedging-tool__versions' aria-label='Hedging versions'>
                <button type='button' className={version === 'v2' ? 'is-active' : ''} onClick={() => setVersion('v2')}>Hedging V2</button>
                <button type='button' className={version === 'v1' ? 'is-active' : ''} onClick={() => setVersion('v1')}>Hedging V1</button>
            </nav>

            <section className='hedging-tool__workspace'>
                {version === 'v1' && <header className='hedging-tool__title'><span>ϟ</span><h1>Hedging Tool</h1><div><small>Market price</small><strong>{price == null ? '—' : price.toFixed(2)}</strong></div></header>}
                {version === 'v2' && <div className='hedging-tool__market-price'><label>Market<select value={symbol} onChange={event => setSymbol(event.target.value)}>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}</select></label><div><small>Market price</small><strong>{price == null ? '—' : price.toFixed(2)}</strong></div></div>}
                {version === 'v1' && <div className='hedging-tool__v1-grid'>
                    <label>Market<select value={symbol} onChange={event => setSymbol(event.target.value)}>{MARKETS.map(market => <option key={market.symbol} value={market.symbol}>{market.name}</option>)}</select></label>
                    <label>Over prediction<input type='number' min='0' max='8' value={overBarrier} onChange={event => setOverBarrier(Number(event.target.value))} /></label>
                    <label>Under prediction<input type='number' min='1' max='9' value={underBarrier} onChange={event => setUnderBarrier(Number(event.target.value))} /></label>
                    <label>Stake per leg ({client.currency || 'USD'})<div className='hedging-tool__stepper'><button type='button' onClick={() => { setStakeA(Math.max(.35, +(stakeA - .05).toFixed(2))); setStakeB(Math.max(.35, +(stakeB - .05).toFixed(2))); }}>−</button><input type='number' min='.35' step='.05' value={stakeA} onChange={event => { const value = Math.max(.35, Number(event.target.value) || .35); setStakeA(value); setStakeB(value); }} /><button type='button' onClick={() => { setStakeA(+(stakeA + .05).toFixed(2)); setStakeB(+(stakeB + .05).toFixed(2)); }}>+</button></div></label>
                    <label>Auto duration<div className='hedging-tool__duration'><input type='number' min='1' max='1000' value={duration} onChange={event => setDuration(Math.max(1, Number(event.target.value) || 1))} /><span>ticks</span></div></label>
                    <div className='hedging-tool__payout hedging-tool__payout--over'><strong>Over {overBarrier}</strong><small>Payout</small><b>{money(quotes.a?.payout)}</b><span>Profit {money(quotes.a ? quotes.a.payout - stakeA : undefined)}</span></div>
                    <div className='hedging-tool__payout hedging-tool__payout--under'><strong>Under {underBarrier}</strong><small>Payout</small><b>{money(quotes.b?.payout)}</b><span>Profit {money(quotes.b ? quotes.b.payout - stakeB : undefined)}</span></div>
                    <button className='hedging-tool__execute' type='button' disabled={isRunning || isQuoting || !quotes.a || !quotes.b} onClick={() => void start(false)}>{isQuoting ? 'Updating Deriv quotes…' : '⚿  Execute hedge'}</button>
                </div>}

                {version === 'v2' && <>
                    <section className='hedging-tool__legs' aria-label='Hedge contracts'>
                        <article className='hedging-tool__leg hedging-tool__leg--a'><h2><i>A</i>Contract A</h2><div className='hedging-tool__leg-fields'><label>Contract type<input value='OVER' readOnly /></label><label>Prediction<input type='number' min='0' max='8' value={overBarrier} onChange={event => setOverBarrier(Number(event.target.value))} /></label><label>Contract A stake ({client.currency || 'USD'})<input type='number' min='.35' step='.01' value={stakeA} onChange={event => setStakeA(Math.max(.35, Number(event.target.value) || .35))} /></label></div><p>Deriv payout: <b>{money(quotes.a?.payout)}</b></p></article>
                        <span className='hedging-tool__pair' aria-hidden='true'>↔</span>
                        <article className='hedging-tool__leg hedging-tool__leg--b'><h2><i>B</i>Contract B</h2><div className='hedging-tool__leg-fields'><label>Contract type<input value='UNDER' readOnly /></label><label>Prediction<input type='number' min='1' max='9' value={underBarrier} onChange={event => setUnderBarrier(Number(event.target.value))} /></label><label>Contract B stake ({client.currency || 'USD'})<input type='number' min='.35' step='.01' value={stakeB} onChange={event => setStakeB(Math.max(.35, Number(event.target.value) || .35))} /></label></div><p>Deriv payout: <b>{money(quotes.b?.payout)}</b></p></article>
                    </section>
                    <section className='hedging-tool__settings'><label>Duration<div className='hedging-tool__duration'><input type='number' min='1' max='1000' value={duration} onChange={event => setDuration(Math.max(1, Number(event.target.value) || 1))} /><span>ticks</span></div></label><label>Target profit ({client.currency || 'USD'})<input type='number' min='.01' step='.01' value={targetProfit} onChange={event => setTargetProfit(Math.max(.01, Number(event.target.value) || .01))} /></label><label>Stop loss ({client.currency || 'USD'})<input type='number' min='.01' step='.01' value={stopLoss} onChange={event => setStopLoss(Math.max(.01, Number(event.target.value) || .01))} /></label></section>
                    <section className='hedging-tool__martingale'><label className='hedging-tool__switch'><input type='checkbox' checked={martingale} onChange={event => setMartingale(event.target.checked)} /><span /><b>Martingale</b></label><small>Increase both stakes only when both contracts lose. Current level: {martingaleStep}</small><label>Multiplier<input type='number' min='1.1' max='10' step='.1' value={multiplier} onChange={event => setMultiplier(Math.min(10, Math.max(1.1, Number(event.target.value) || 1.1)))} /></label></section>
                    <div className='hedging-tool__actions'><button type='button' disabled={isRunning || isQuoting || !quotes.a || !quotes.b} onClick={() => void start(false)}>▷　Run once</button><button type='button' disabled={isRunning || isQuoting || !quotes.a || !quotes.b} onClick={() => void start(true)}>▷　Run continuously</button>{isRunning && <button type='button' className='hedging-tool__stop' onClick={() => { stopRequested.current = true; setMessage('Stop requested. Current contracts will settle first.'); }}>Stop after settlement</button>}</div>
                </>}
                {isQuoting && <p className='hedging-tool__status' role='status'>Getting live proposals from Deriv…</p>}
                {quoteError && <p className='hedging-tool__error' role='alert'>{quoteError}</p>}
                {message && <p className='hedging-tool__status' role='status'>{message}</p>}
                {version === 'v2' && <p className='hedging-tool__disclaimer'>Combined stake per pair: <b>{money(totalStake * multiplier ** (martingale ? martingaleStep : 0))}</b>. Target and stop are checked after both contracts settle. Deriv purchases are separate and not atomic; both legs can lose.</p>}
                {version === 'v1' && <p className='hedging-tool__disclaimer'>Estimates use live Deriv proposals. Contract purchases are separate, not atomic; both legs can lose.</p>}
            </section>

            <section className='hedging-tool__trades'><header><h2><Localize i18n_default_text='Hedge session' /></h2><strong className={sessionProfit >= 0 ? 'is-positive' : 'is-negative'}>Session P/L: {money(sessionProfit)}</strong></header><p>{settledPairs} paired run{settledPairs === 1 ? '' : 's'} settled. Open contract status, entry/exit spots, and transaction details are available in the shared Deriv trade panel.</p></section>
        </main>
    );
});

export default HedgingTool;
