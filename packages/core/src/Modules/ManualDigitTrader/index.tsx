import React from 'react';

import { redirectToLogin, useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';

import useAIDigitScan from '../Analyser/use-ai-digit-scan';
import { lastDigitFromQuote } from '../Analyser/digit-scan';

import './manual-digit-trader.scss';

const MARKETS = [
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index' },
];

type TLevel = 'Beginner' | 'Intermediate' | 'Pro' | 'Auto';
type TPair = { over: number; under: number; label: string };
type TQuote = { id: string; payout?: number; ask_price?: number };
type TProposalResponse = { proposal?: TQuote; error?: { message?: string } };
type TBuyResponse = { buy?: { contract_id?: number }; error?: { message?: string } };

const STRATEGIES: Record<Exclude<TLevel, 'Auto'>, TPair[]> = {
    Beginner: [
        { over: 1, under: 8, label: 'Over 1 / Under 8' },
        { over: 2, under: 7, label: 'Over 2 / Under 7' },
    ],
    Intermediate: [
        { over: 2, under: 7, label: 'Over 2 / Under 7' },
        { over: 3, under: 6, label: 'Over 3 / Under 6' },
    ],
    Pro: [
        { over: 3, under: 6, label: 'Over 3 / Under 6' },
        { over: 4, under: 5, label: 'Over 4 / Under 5' },
    ],
};

const ManualDigitTrader = () => {
    const WS = useWS();
    const { client, common } = useStore();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [level, setLevel] = React.useState<TLevel>('Beginner');
    const [strategy_index, setStrategyIndex] = React.useState(0);
    const [stake, setStake] = React.useState('1');
    const [duration, setDuration] = React.useState('1');
    const [message, setMessage] = React.useState('');
    const [quotes_by_type, setQuotesByType] = React.useState<Record<string, TQuote>>({});
    const [is_trading, setIsTrading] = React.useState(false);
    const { scan, quotes, quote_precision, is_loading, error, connection_status } = useAIDigitScan(symbol, 100);
    const currency = client.currency || 'USD';
    const amount = Math.max(0.35, Number(stake) || 1);
    const tick_count = Math.max(1, Math.min(10, Math.floor(Number(duration) || 1)));
    const market_name = MARKETS.find(market => market.symbol === symbol)?.name || symbol;
    const current_quote = quotes[quotes.length - 1];
    const recent_digits = quotes.slice(-10).map(quote => lastDigitFromQuote(quote, quote_precision));
    const active_pairs = level === 'Auto' ? STRATEGIES.Pro : STRATEGIES[level];
    const selected_pair = active_pairs[Math.min(strategy_index, active_pairs.length - 1)] || STRATEGIES.Beginner[0];
    const live = connection_status === 'connected' && !error;
    const sparkline = quotes.slice(-35);
    const spark_min = Math.min(...(sparkline.length ? sparkline : [0]));
    const spark_max = Math.max(...(sparkline.length ? sparkline : [1]));
    const spark_points = sparkline
        .map(
            (value, index) =>
                `${(index / Math.max(1, sparkline.length - 1)) * 100},${36 - ((value - spark_min) / Math.max(0.000001, spark_max - spark_min)) * 30}`
        )
        .join(' ');
    const over_frequency = scan.counts.slice(selected_pair.over + 1).reduce((sum, value) => sum + value, 0);
    const under_frequency = scan.counts.slice(0, selected_pair.under).reduce((sum, value) => sum + value, 0);
    const scan_contract = over_frequency >= under_frequency ? 'DIGITOVER' : 'DIGITUNDER';

    React.useEffect(() => {
        let mounted = true;
        let sequence = 0;
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const request_quotes = async () => {
            if (typeof socket?.send !== 'function') {
                setQuotesByType({});
                return;
            }
            const current_sequence = ++sequence;
            try {
                const responses = await Promise.all(
                    [
                        ['DIGITOVER', selected_pair.over],
                        ['DIGITUNDER', selected_pair.under],
                    ].map(async ([contract_type, barrier]) => {
                        const response = (await socket.send({
                            proposal: 1,
                            amount,
                            basis: 'stake',
                            contract_type,
                            currency,
                            duration: tick_count,
                            duration_unit: 't',
                            underlying_symbol: symbol,
                            barrier: String(barrier),
                        })) as TProposalResponse;
                        if (response.error || !response.proposal)
                            throw new Error(response.error?.message || 'Live payout quote is unavailable.');
                        return [contract_type, response.proposal] as const;
                    })
                );
                if (mounted && current_sequence === sequence) setQuotesByType(Object.fromEntries(responses));
            } catch {
                if (mounted && current_sequence === sequence) setQuotesByType({});
            }
        };
        const timer = window.setTimeout(() => {
            request_quotes();
        }, 200);
        return () => {
            mounted = false;
            window.clearTimeout(timer);
            sequence += 1;
        };
    }, [WS, amount, currency, selected_pair.over, selected_pair.under, symbol, tick_count]);

    const trade = async (contract_type: 'DIGITOVER' | 'DIGITUNDER') => {
        if (!client.is_logged_in) {
            await redirectToLogin(common.current_language);
            return;
        }
        const socket = typeof WS?.authorized?.send === 'function' ? WS.authorized : WS;
        const buy_socket = typeof WS?.authorized?.buy === 'function' ? WS.authorized : WS;
        const displayed_quote = quotes_by_type[contract_type];
        const barrier = contract_type === 'DIGITOVER' ? selected_pair.over : selected_pair.under;
        const side = contract_type === 'DIGITOVER' ? `Over ${barrier}` : `Under ${barrier}`;
        if (!displayed_quote?.id || typeof socket?.send !== 'function' || typeof buy_socket?.buy !== 'function') {
            setMessage('A live payout quote is not ready. Please wait and try again.');
            return;
        }
        if (
            !window.confirm(
                `Place a ${side} ${tick_count}-tick trade on ${market_name} for ${amount.toFixed(2)} ${currency}?`
            )
        )
            return;
        setIsTrading(true);
        setMessage(`Placing ${side} trade…`);
        try {
            const fresh_quote = (await socket.send({
                proposal: 1,
                amount,
                basis: 'stake',
                contract_type,
                currency,
                duration: tick_count,
                duration_unit: 't',
                underlying_symbol: symbol,
                barrier: String(barrier),
            })) as TProposalResponse;
            if (fresh_quote.error || !fresh_quote.proposal?.id)
                throw new Error(fresh_quote.error?.message || 'Could not refresh the payout quote.');
            const proposal = fresh_quote.proposal;
            const response = (await buy_socket.buy({
                proposal_id: proposal.id,
                price: proposal.ask_price || amount,
            })) as TBuyResponse;
            if (response.error || !response.buy?.contract_id)
                throw new Error(response.error?.message || 'The trade was not accepted.');
            setMessage(`${side} trade opened on ${market_name}. Contract #${response.buy.contract_id}.`);
        } catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'Could not place the trade.');
        } finally {
            setIsTrading(false);
        }
    };

    const choose_level = (next_level: TLevel) => {
        setLevel(next_level);
        setStrategyIndex(0);
    };
    const payout_text = (type: string) => {
        const payout = quotes_by_type[type]?.payout;
        return payout === undefined ? '—' : `${payout.toFixed(2)} ${currency}`;
    };

    return (
        <main className='manual-digit-trader'>
            <div className='mdt__wrap'>
                <section className='mdt__market-head'>
                    <div className='mdt__market-icon'>
                        <span>▥</span>
                        <i>{symbol.includes('100') ? '100' : symbol.split('_')[1] || '10'}</i>
                    </div>
                    <label className='mdt__market-select' aria-label='Select market'>
                        <select value={symbol} onChange={event => setSymbol(event.target.value)}>
                            {MARKETS.map(market => (
                                <option key={market.symbol} value={market.symbol}>
                                    {market.name}
                                </option>
                            ))}
                        </select>
                        <strong>{market_name}</strong>
                        <span>
                            {current_quote === undefined ? '—' : current_quote.toFixed(quote_precision ?? 2)}{' '}
                            <small>
                                {error
                                    ? 'Market unavailable'
                                    : live
                                      ? 'Live'
                                      : is_loading
                                        ? 'Connecting…'
                                        : 'Waiting for ticks'}
                            </small>
                        </span>
                    </label>
                    <svg
                        className='mdt__sparkline'
                        viewBox='0 0 100 40'
                        role='img'
                        aria-label='Recent market price trend'
                    >
                        {spark_points && <polyline points={spark_points} />}
                    </svg>
                    <span className='mdt__market-chevron' aria-hidden='true'>
                        ⌄
                    </span>
                </section>

                <nav className='mdt__levels' aria-label='Trading skill level'>
                    {(['Beginner', 'Intermediate', 'Pro', 'Auto'] as TLevel[]).map((item, index) => (
                        <button
                            type='button'
                            key={item}
                            className={level === item ? 'is-active' : ''}
                            onClick={() => choose_level(item)}
                            aria-pressed={level === item}
                        >
                            <span aria-hidden='true'>{['♧', '▥', '♕', 'ϟ'][index]}</span>
                            {item}
                        </button>
                    ))}
                </nav>

                <section className='mdt__card mdt__probability'>
                    <header>
                        <h2>
                            <span>▥</span> Digit Probability Analysis
                        </h2>
                        <div>
                            <i className={live ? 'is-live' : ''} />
                            {live ? 'Live Analysis' : error || 'Connecting'}
                            <b title='Observed frequency from the latest 100 ticks; it does not predict the next digit.'>
                                ⓘ
                            </b>
                        </div>
                    </header>
                    <div className='mdt__digits'>
                        {scan.counts.map((count, digit) => {
                            const percent = scan.sample_size ? (count / scan.sample_size) * 100 : 0;
                            const last_digit = recent_digits[recent_digits.length - 1];
                            const tone =
                                digit === 0 || digit === 1 || digit === 5
                                    ? 'teal'
                                    : digit === 2 || digit === 4
                                      ? 'red'
                                      : 'gray';
                            return (
                                <div
                                    className={`mdt__digit mdt__digit--${tone}${last_digit === digit ? ' is-current' : ''}`}
                                    key={digit}
                                >
                                    <span
                                        className='mdt__ring'
                                        style={{ '--progress': `${percent * 3.6}deg` } as React.CSSProperties}
                                    >
                                        <b>{digit}</b>
                                        <small>{percent.toFixed(1)}%</small>
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>

                <section className='mdt__card mdt__pattern'>
                    <header>
                        <h2>
                            <span>◷</span> Last 10 Digit Pattern
                        </h2>
                        <small>
                            Most recent on right <b title='Digits are extracted from the live tick quote.'>ⓘ</b>
                        </small>
                    </header>
                    <div className='mdt__recent'>
                        {recent_digits.map((digit, index) => (
                            <span
                                key={`${index}-${digit}`}
                                className={
                                    digit < selected_pair.over
                                        ? 'is-green'
                                        : digit > selected_pair.under
                                          ? 'is-red'
                                          : ''
                                }
                            >
                                {digit}
                            </span>
                        ))}
                    </div>
                </section>

                <section className='mdt__card mdt__strategy-choice'>
                    <header>
                        <h2>
                            <span>⌖</span> Select Prediction
                        </h2>
                        <small>Choose a barrier pair for your skill level</small>
                    </header>
                    <div className='mdt__pair-list'>
                        {active_pairs.map((pair, index) => (
                            <button
                                type='button'
                                key={pair.label}
                                onClick={() => setStrategyIndex(index)}
                                className={strategy_index === index ? 'is-selected' : ''}
                                aria-pressed={strategy_index === index}
                            >
                                <i /> <strong>{pair.label}</strong>
                                <span>↗</span>
                            </button>
                        ))}
                    </div>
                </section>

                <section className='mdt__card mdt__settings'>
                    <header>
                        <h2>
                            <span>⚙</span> Trade Settings
                        </h2>
                        <small>
                            Configure your trade{' '}
                            <b title='Payout shows the quoted total return for a winning trade.'>ⓘ</b>
                        </small>
                    </header>
                    <div className='mdt__inputs'>
                        <label>
                            <span>Stake ({currency})</span>
                            <div>
                                <b>$</b>
                                <input
                                    type='number'
                                    min='0.35'
                                    step='0.01'
                                    value={stake}
                                    onChange={event => setStake(event.target.value)}
                                />
                            </div>
                        </label>
                        <label>
                            <span>Ticks (Duration)</span>
                            <div>
                                <b>#</b>
                                <input
                                    type='number'
                                    min='1'
                                    max='10'
                                    value={duration}
                                    onChange={event => setDuration(event.target.value)}
                                />
                            </div>
                        </label>
                        <label>
                            <span>Selected Type</span>
                            <div>
                                <b>⌁</b>
                                <select value='manual' disabled>
                                    <option value='manual'>Manual</option>
                                </select>
                            </div>
                        </label>
                    </div>
                    <p className='mdt__tip'>
                        <span>♧</span> Click Over {selected_pair.over} or Under {selected_pair.under} to buy a{' '}
                        {tick_count}-tick contract. Payout is the total return on a winning trade.
                    </p>
                    <div className='mdt__trade-actions'>
                        <button
                            type='button'
                            className='mdt__trade mdt__trade--over'
                            onClick={() => trade('DIGITOVER')}
                            disabled={is_trading || !quotes_by_type.DIGITOVER}
                        >
                            <strong>↗ Over {selected_pair.over}</strong>
                            <small>
                                Payout <b>{payout_text('DIGITOVER')}</b>
                            </small>
                        </button>
                        <button
                            type='button'
                            className='mdt__scan-trade'
                            onClick={() => trade(scan_contract)}
                            disabled={is_trading || !quotes_by_type.DIGITOVER || !quotes_by_type.DIGITUNDER}
                        >
                            Scan
                            <br />
                            &amp;
                            <br />
                            Trade{' '}
                            <small>
                                {tick_count} tick{tick_count === 1 ? '' : 's'}
                            </small>
                        </button>
                        <button
                            type='button'
                            className='mdt__trade mdt__trade--under'
                            onClick={() => trade('DIGITUNDER')}
                            disabled={is_trading || !quotes_by_type.DIGITUNDER}
                        >
                            <strong>↘ Under {selected_pair.under}</strong>
                            <small>
                                Payout <b>{payout_text('DIGITUNDER')}</b>
                            </small>
                        </button>
                    </div>
                    {message && (
                        <p className='mdt__message' role='status'>
                            {message}
                        </p>
                    )}
                </section>

                <section className='mdt__card mdt__skill-map'>
                    <header>
                        <h2>
                            <span>▤</span> Strategy Map by Skill Level
                        </h2>
                        <small>
                            Quick reference{' '}
                            <b title='Beginner pairs use wider barriers. Pro pairs use closer barriers.'>ⓘ</b>
                        </small>
                    </header>
                    <div>
                        {(['Beginner', 'Intermediate', 'Pro'] as const).map((item, index) => (
                            <article className={`mdt__skill mdt__skill--${item.toLowerCase()}`} key={item}>
                                <h3>
                                    <span>{['♧', '▥', '♕'][index]}</span>
                                    {item}
                                </h3>
                                {STRATEGIES[item].map(pair => (
                                    <p key={pair.label}>
                                        <i />
                                        {pair.label}
                                    </p>
                                ))}
                            </article>
                        ))}
                    </div>
                </section>
                <p className='mdt__disclaimer'>
                    Digit frequency describes recent history and cannot predict the next tick. Trading involves risk.
                </p>
            </div>
        </main>
    );
};

export default ManualDigitTrader;
