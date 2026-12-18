import React from 'react';

import { redirectToLogin, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';

import useAIDigitScan from '../Analyser/use-ai-digit-scan';
import './double-double.scss';

type TSide = 'over' | 'under' | 'even' | 'odd' | 'match' | 'differ' | 'rise' | 'fall';
type TStrategy = {
    id: string;
    title: string;
    subtitle: string;
    icon: string;
    first: TSide;
    first_barrier: number;
    next: TSide;
    next_barrier: number;
};
const STRATEGIES: TStrategy[] = [
    {
        id: 'over-two-four',
        title: 'Over 2 → Over 4 on loss',
        subtitle: 'Barrier shifts after a losing trade',
        icon: '↗',
        first: 'over',
        first_barrier: 2,
        next: 'over',
        next_barrier: 4,
    },
    {
        id: 'under-seven-three',
        title: 'Under 7 → Over 3 on loss',
        subtitle: 'Barrier shifts after a losing trade',
        icon: '↘',
        first: 'under',
        first_barrier: 7,
        next: 'over',
        next_barrier: 3,
    },
    {
        id: 'over-three-under-seven',
        title: 'Over 3 → Under 7 on loss',
        subtitle: 'Barrier shifts after a losing trade',
        icon: '⤨',
        first: 'over',
        first_barrier: 3,
        next: 'under',
        next_barrier: 7,
    },
    {
        id: 'even-odd',
        title: 'Even / Odd',
        subtitle: 'Pick a lane · stake · martingale',
        icon: '⊞',
        first: 'even',
        first_barrier: 0,
        next: 'odd',
        next_barrier: 0,
    },
    {
        id: 'over-under',
        title: 'Over / Under',
        subtitle: 'Choose digit barriers · left / right',
        icon: '▱',
        first: 'over',
        first_barrier: 5,
        next: 'under',
        next_barrier: 4,
    },
    {
        id: 'matches-differs',
        title: 'Matches / Differs',
        subtitle: 'Choose prediction digits · left / right',
        icon: '⌁',
        first: 'match',
        first_barrier: 5,
        next: 'differ',
        next_barrier: 5,
    },
    {
        id: 'rise-fall',
        title: 'Rise / Fall',
        subtitle: 'Price lane · stake · martingale',
        icon: '↗',
        first: 'rise',
        first_barrier: 0,
        next: 'fall',
        next_barrier: 0,
    },
];
const MARKETS = [
    ['R_10', 'Volatility 10 Index'],
    ['R_25', 'Volatility 25 Index'],
    ['R_50', 'Volatility 50 Index'],
    ['R_75', 'Volatility 75 Index'],
    ['R_100', 'Volatility 100 Index'],
    ['1HZ100V', 'Volatility 100 (1s) Index'],
];
const TYPE: Record<TSide, string> = {
    over: 'DIGITOVER',
    under: 'DIGITUNDER',
    even: 'DIGITEVEN',
    odd: 'DIGITODD',
    match: 'DIGITMATCH',
    differ: 'DIGITDIFF',
    rise: 'CALL',
    fall: 'PUT',
};
type TSettings = {
    symbol: string;
    stake: string;
    multiplier: string;
    duration: string;
    mode: string;
    martingale: boolean;
    take_profit: string;
    stop_loss: string;
    barriers: Record<string, [number, number]>;
};
const DEFAULTS: TSettings = {
    symbol: 'R_10',
    stake: '0.35',
    multiplier: '2',
    duration: '1',
    mode: 'Both',
    martingale: false,
    take_profit: '5',
    stop_loss: '20',
    barriers: {},
};
const LABEL: Record<TSide, string> = {
    over: 'Over',
    under: 'Under',
    even: 'Even',
    odd: 'Odd',
    match: 'Matches',
    differ: 'Differs',
    rise: 'Rise',
    fall: 'Fall',
};
const DoubleDouble = () => {
    const WS = useWS();
    const { client, common } = useStore();
    const [settings, setSettings] = React.useState<TSettings>(() => {
        try {
            return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('matech_double_double_v1') || '{}') };
        } catch {
            return DEFAULTS;
        }
    });
    const [selected, setSelected] = React.useState<string[]>(['over-two-four', 'under-seven-three']);
    const [active, setActive] = React.useState('over-two-four');
    const [running, setRunning] = React.useState(false);
    const [message, setMessage] = React.useState('Ready. Choose settings before buying.');
    const [sessionProfit, setSessionProfit] = React.useState(0);
    const stopRef = React.useRef(false);
    const { quotes, error, is_loading } = useAIDigitScan(settings.symbol, 100);
    const price = quotes[quotes.length - 1];
    React.useEffect(() => {
        bot_store.attachSocket(WS, client.currency || 'USD', client.loginid || 'guest');
    }, [WS, client.currency, client.loginid]);
    React.useEffect(() => {
        try {
            localStorage.setItem('matech_double_double_v1', JSON.stringify(settings));
        } catch {
            /* storage is optional */
        }
    }, [settings]);
    React.useEffect(
        () => () => {
            stopRef.current = true;
        },
        []
    );
    const change = <K extends keyof TSettings>(key: K, value: TSettings[K]) =>
        setSettings(prev => ({ ...prev, [key]: value }));
    const pair = (strategy: TStrategy) =>
        settings.barriers[strategy.id] || [strategy.first_barrier, strategy.next_barrier];
    const updateBarrier = (strategy: TStrategy, which: 0 | 1, value: number) => {
        const current = pair(strategy) as [number, number];
        current[which] = value;
        setSettings(prev => ({ ...prev, barriers: { ...prev.barriers, [strategy.id]: current } }));
    };
    const toggleStrategy = (strategy: TStrategy) => {
        setActive(strategy.id);
        setSelected(current =>
            current.includes(strategy.id)
                ? current.length > 1
                    ? current.filter(id => id !== strategy.id)
                    : current
                : current.length < 2
                  ? [...current, strategy.id]
                  : [current[0], strategy.id]
        );
    };
    const settle = React.useCallback(
        (contract_id: number) =>
            new Promise<number>((resolve, reject) => {
                const socket = typeof WS?.subscribeProposalOpenContract === 'function' ? WS : WS?.authorized;
                if (!socket?.subscribeProposalOpenContract) {
                    reject(new Error('Contract monitoring is unavailable.'));
                    return;
                }
                const subscription: { current?: { unsubscribe?: () => void } } = {};
                subscription.current = socket.subscribeProposalOpenContract(contract_id, (response: any) => {
                    if (response?.error) {
                        subscription.current?.unsubscribe?.();
                        reject(new Error(response.error.message || 'Contract monitoring failed.'));
                        return;
                    }
                    const item = response?.proposal_open_contract;
                    if (item && (item.is_sold || ['won', 'lost', 'sold'].includes(item.status || ''))) {
                        subscription.current?.unsubscribe?.();
                        resolve(Number(item.profit || 0));
                    }
                });
            }),
        [WS]
    );
    const run = React.useCallback(async () => {
        if (running) return;
        if (!client.is_logged_in) {
            await redirectToLogin(common.current_language);
            return;
        }
        if (!window.confirm('Start Double Double live trading? This can place real trades and lose money.')) return;
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const buy_socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        if (!socket?.send || !buy_socket?.buy) {
            setMessage('The authorized Deriv trading connection is not ready.');
            return;
        }
        const selected_lanes = selected
            .map(id => STRATEGIES.find(item => item.id === id))
            .filter(Boolean) as TStrategy[];
        const lanes =
            settings.mode === 'First strategy'
                ? selected_lanes.slice(0, 1)
                : settings.mode === 'Second strategy'
                  ? selected_lanes.slice(1, 2)
                  : selected_lanes;
        if (!lanes.length) return;
        stopRef.current = false;
        setRunning(true);
        setSessionProfit(0);
        bot_store.setRunError('');
        bot_store.setRunning(true);
        const currency = client.currency || 'USD';
        const stake = Math.max(0.35, Number(settings.stake) || 0.35);
        const target = Math.max(0, Number(settings.take_profit) || 0);
        const stop = Math.max(0, Number(settings.stop_loss) || 0);
        const multiplier = Math.max(1, Math.min(10, Number(settings.multiplier) || 2));
        let total = 0;
        let count = 0;
        const lane_losses: Record<string, boolean> = {};
        const lane_levels: Record<string, number> = {};
        try {
            while (!stopRef.current) {
                // Lanes trade sequentially so shared take-profit and stop-loss limits stay accurate.
                // eslint-disable-next-line no-restricted-syntax
                for (const strategy of lanes) {
                    if (stopRef.current) break;
                    const use_next = !!lane_losses[strategy.id];
                    const barrier_pair = pair(strategy);
                    const side = use_next ? strategy.next : strategy.first;
                    const barrier = use_next ? barrier_pair[1] : barrier_pair[0];
                    const amount =
                        stake *
                        (settings.martingale && use_next
                            ? multiplier ** Math.min(lane_levels[strategy.id] || 1, 8)
                            : 1);
                    setMessage(`${strategy.title}: requesting live quote…`);
                    const request: Record<string, unknown> = {
                        proposal: 1,
                        amount,
                        basis: 'stake',
                        contract_type: TYPE[side],
                        currency,
                        duration: Math.max(1, Number(settings.duration) || 1),
                        duration_unit: 't',
                        symbol: settings.symbol,
                    };
                    if (['over', 'under', 'match', 'differ'].includes(side))
                        request.barrier = String(Math.max(0, Math.min(9, barrier)));
                    // Each lane waits for settlement before advancing its martingale state.
                    // eslint-disable-next-line no-await-in-loop
                    const proposal = (await socket.send(request)) as any;
                    if (proposal?.error || !proposal?.proposal?.id)
                        throw new Error(proposal?.error?.message || 'Could not get a contract quote.');
                    // Each lane waits for settlement before advancing its martingale state.
                    // eslint-disable-next-line no-await-in-loop
                    const bought = (await buy_socket.buy({
                        proposal_id: proposal.proposal.id,
                        price: proposal.proposal.ask_price,
                    })) as any;
                    if (bought?.error || !bought?.buy?.contract_id)
                        throw new Error(bought?.error?.message || 'Deriv did not accept the purchase.');
                    const id = `double-double-${bought.buy.contract_id}`;
                    bot_store.addTransaction({
                        id,
                        contract_id: bought.buy.contract_id,
                        trade_type: LABEL[side],
                        contract_type: TYPE[side],
                        symbol: settings.symbol,
                        currency,
                        duration: Number(settings.duration) || 1,
                        duration_unit: 't',
                        buy_price: amount,
                        status: 'open',
                        time: Date.now(),
                    });
                    bot_store.addJournal({
                        id: `${id}-opened`,
                        time: Date.now(),
                        type: 'info',
                        message: `Double Double opened ${LABEL[side]} on ${settings.symbol} (${strategy.title}).`,
                    });
                    // Each lane waits for settlement before advancing its martingale state.
                    // eslint-disable-next-line no-await-in-loop
                    const profit = await settle(bought.buy.contract_id);
                    bot_store.updateTransaction(id, {
                        status: profit >= 0 ? 'won' : 'lost',
                        profit,
                        payout: Math.max(0, amount + profit),
                    });
                    bot_store.setStats({
                        ...bot_store.stats,
                        total_stake: bot_store.stats.total_stake + amount,
                        total_payout: bot_store.stats.total_payout + Math.max(0, amount + profit),
                        number_of_runs: bot_store.stats.number_of_runs + 1,
                        contracts_won: bot_store.stats.contracts_won + (profit >= 0 ? 1 : 0),
                        contracts_lost: bot_store.stats.contracts_lost + (profit < 0 ? 1 : 0),
                        profit: bot_store.stats.profit + profit,
                    });
                    total += profit;
                    count += 1;
                    lane_losses[strategy.id] = profit < 0;
                    lane_levels[strategy.id] = profit < 0 ? (lane_levels[strategy.id] || 0) + 1 : 0;
                    setSessionProfit(total);
                    setMessage(`${strategy.title} settled · ${total.toFixed(2)} ${currency} session P/L.`);
                    if ((target > 0 && total >= target) || (stop > 0 && total <= -stop)) {
                        stopRef.current = true;
                        break;
                    }
                }
            }
            setMessage('Stopped. Open contracts were allowed to settle.');
        } catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'Double Double stopped after an error.');
            bot_store.setRunError(reason instanceof Error ? reason.message : 'Double Double error.');
        } finally {
            setRunning(false);
            bot_store.setRunning(false);
        }
    }, [WS, client.currency, client.is_logged_in, common.current_language, running, selected, settings, settle]);
    const stop = () => {
        stopRef.current = true;
        setMessage('Stopping after current contract settles…');
    };
    React.useEffect(() => {
        const handler = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command === 'run') run();
            if (command === 'stop') stop();
        };
        window.addEventListener('deriv-double-double-command', handler);
        return () => window.removeEventListener('deriv-double-double-command', handler);
    }, [run]);
    const strategy = STRATEGIES.find(item => item.id === active) || STRATEGIES[0];
    const barriers = pair(strategy);
    const transactions = bot_store.transactions
        .filter((item: any) => item.id?.startsWith('double-double-'))
        .slice(-8)
        .reverse();
    const wins = transactions.filter((item: any) => item.status === 'won').length;
    const losses = transactions.filter((item: any) => item.status === 'lost').length;

    return (
        <main className='double-double' aria-label='Double Double'>
            <header className='double-double__intro'>
                <div>
                    <span>DOUBLE DOUBLE</span>
                    <h1>Two strategies. One trading workspace.</h1>
                    <p>Choose up to two strategy lanes, set your shared risk limits, and review live results.</p>
                </div>
                <label>
                    Market
                    <select value={settings.symbol} onChange={event => change('symbol', event.target.value)}>
                        {MARKETS.map(([symbol, name]) => (
                            <option key={symbol} value={symbol}>
                                {name}
                            </option>
                        ))}
                    </select>
                </label>
            </header>
            <div className='double-double__workspace'>
                <aside className='double-double__strategy-list'>
                    <h2>Choose &amp; start any 2 strategies</h2>
                    {STRATEGIES.map(item => (
                        <button
                            type='button'
                            key={item.id}
                            className={`double-double__strategy${active === item.id ? ' is-active' : ''}${selected.includes(item.id) ? ' is-selected' : ''}`}
                            onClick={() => toggleStrategy(item)}
                            aria-pressed={selected.includes(item.id)}
                        >
                            <span className='double-double__strategy-icon'>{item.icon}</span>
                            <span>
                                <strong>{item.title}</strong>
                                <small>{item.subtitle}</small>
                            </span>
                            <i>{selected.includes(item.id) ? '✓' : '+'}</i>
                        </button>
                    ))}
                </aside>
                <section className='double-double__config'>
                    <header className='double-double__config-heading'>
                        <div className='double-double__lane-icon'>{strategy.icon}</div>
                        <div>
                            <h2>{strategy.title}</h2>
                            <p>{strategy.subtitle}</p>
                        </div>
                        <button type='button' disabled={running} onClick={run}>
                            {running ? 'Running…' : 'Run selected'}
                        </button>
                    </header>
                    <div className='double-double__fields'>
                        <label>
                            Stake ({client.currency || 'USD'})
                            <input
                                type='number'
                                min='0.35'
                                step='0.01'
                                value={settings.stake}
                                onChange={event => change('stake', event.target.value)}
                            />
                        </label>
                        <label>
                            Martingale multiplier
                            <input
                                type='number'
                                min='1'
                                max='10'
                                step='0.1'
                                value={settings.multiplier}
                                onChange={event => change('multiplier', event.target.value)}
                            />
                        </label>
                        <label>
                            Duration (ticks)
                            <input
                                type='number'
                                min='1'
                                max='10'
                                value={settings.duration}
                                onChange={event => change('duration', event.target.value)}
                            />
                        </label>
                        <label>
                            Mode
                            <select value={settings.mode} onChange={event => change('mode', event.target.value)}>
                                <option>Both</option>
                                <option>First strategy</option>
                                <option>Second strategy</option>
                            </select>
                        </label>
                        <label className='double-double__toggle-row'>
                            Martingale
                            <button
                                type='button'
                                className={`double-double__switch${settings.martingale ? ' is-on' : ''}`}
                                onClick={() => change('martingale', !settings.martingale)}
                                aria-pressed={settings.martingale}
                            >
                                <i />
                            </button>
                        </label>
                    </div>
                    <fieldset className='double-double__risk'>
                        <legend>Combined TP / SL</legend>
                        <label>
                            TP
                            <input
                                type='number'
                                min='0'
                                step='0.01'
                                value={settings.take_profit}
                                onChange={event => change('take_profit', event.target.value)}
                            />
                        </label>
                        <label>
                            SL
                            <input
                                type='number'
                                min='0'
                                step='0.01'
                                value={settings.stop_loss}
                                onChange={event => change('stop_loss', event.target.value)}
                            />
                        </label>
                    </fieldset>
                    <div className='double-double__trade-pair'>
                        <label>
                            Trade
                            <div>
                                <select value={strategy.first} disabled>
                                    <option value={strategy.first}>{LABEL[strategy.first]}</option>
                                </select>
                                <input
                                    aria-label='Trade barrier'
                                    type='number'
                                    min='0'
                                    max='9'
                                    value={barriers[0]}
                                    onChange={event => updateBarrier(strategy, 0, Number(event.target.value))}
                                    disabled={!['over', 'under', 'match', 'differ'].includes(strategy.first)}
                                />
                            </div>
                        </label>
                        <label>
                            After loss
                            <div>
                                <select value={strategy.next} disabled>
                                    <option value={strategy.next}>{LABEL[strategy.next]}</option>
                                </select>
                                <input
                                    aria-label='After-loss barrier'
                                    type='number'
                                    min='0'
                                    max='9'
                                    value={barriers[1]}
                                    onChange={event => updateBarrier(strategy, 1, Number(event.target.value))}
                                    disabled={!['over', 'under', 'match', 'differ'].includes(strategy.next)}
                                />
                            </div>
                        </label>
                    </div>
                    <div className='double-double__market'>
                        <span>Market</span>
                        <strong>{MARKETS.find(([symbol]) => symbol === settings.symbol)?.[1]}</strong>
                    </div>
                    <p className='double-double__message' role='status'>
                        {is_loading ? 'Loading market data…' : error || message}
                    </p>
                </section>
            </div>
            <section className='double-double__results'>
                <div className='double-double__stats'>
                    {[
                        ['Current tick', price === undefined ? '—' : price.toFixed(3)],
                        ['Open contracts', `${transactions.filter((item: any) => item.status === 'open').length}/5`],
                        ['Trades', String(wins + losses)],
                        ['Win rate', `${wins + losses ? ((wins / (wins + losses)) * 100).toFixed(1) : '0.0'}%`],
                        [
                            'Profit',
                            `${sessionProfit >= 0 ? '+' : ''}${sessionProfit.toFixed(2)} ${client.currency || 'USD'}`,
                        ],
                    ].map(([label, value]) => (
                        <div key={label}>
                            <small>{label}</small>
                            <strong>{value}</strong>
                        </div>
                    ))}
                </div>
                <h2>Positions &amp; trade history ({transactions.length})</h2>
                {transactions.length ? (
                    <div className='double-double__history'>
                        {transactions.map((item: any) => (
                            <div key={item.id}>
                                <span>
                                    {item.trade_type} · {item.symbol}
                                </span>
                                <span>{item.status}</span>
                                <strong>
                                    {Number(item.profit || 0).toFixed(2)} {item.currency}
                                </strong>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p>No trades yet. Trade history will appear here.</p>
                )}
            </section>
        </main>
    );
};

export default DoubleDouble;
