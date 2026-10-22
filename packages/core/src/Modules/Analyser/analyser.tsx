import React from 'react';
import { useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { Button, Text } from '@deriv/components';
import { getSavedStrategies, queueBotParameters, routes } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from '../Dashboard/load-strategy-modal';

import { lastDigitFromQuote, pct } from './digit-scan';
import useDigitScan from './use-digit-scan';

const MARKETS = [
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
];

type TEntryGate = {
    digit: number;
    long_pct: number;
    short_pct: number;
    recent_hits: number;
    left_pct: number;
    right_pct: number;
    passed: boolean;
};

const getEntryGate = (quotes: string[], digit: number): TEntryGate | null => {
    const digits = quotes.slice(-100).map(quote => lastDigitFromQuote(quote));
    if (digits.length < 100) return null;
    const count = (sample: number[], target: number) => sample.filter(value => value === target).length;
    const long_count = count(digits, digit);
    const short_count = count(digits.slice(-25), digit);
    const recent_hits = count(digits.slice(-5), digit);
    const left_pct = (count(digits, (digit + 9) % 10) / 100) * 100;
    const right_pct = (count(digits, (digit + 1) % 10) / 100) * 100;
    const long_pct = long_count;
    const short_pct = (short_count / 25) * 100;
    return {
        digit,
        long_pct,
        short_pct,
        recent_hits,
        left_pct,
        right_pct,
        passed: long_pct >= 12.5 && short_pct > long_pct && recent_hits >= 2 && (left_pct >= 11 || right_pct >= 11),
    };
};

type TTradeFocus = 'even_odd' | 'over_under' | 'match_diff';

type TSignalCard = {
    type: 'OVER' | 'UNDER' | 'EVEN' | 'ODD' | 'MATCHES' | 'DIFFERS';
    barrier: number;
    label: string;
    state: 'buy' | 'danger' | 'neutral';
    risk_pct: number;
    win_pct: number;
    win_metric_label?: string;
    risk_metric_label?: string;
    msg: string;
};

const makeSignalCard = (
    type: TSignalCard['type'],
    barrier: number,
    label: string,
    losing_count: number,
    total: number,
    expected_loss_pct: number
): TSignalCard => {
    const risk_pct = total ? (losing_count / total) * 100 : 0;
    const state =
        total < 100
            ? 'neutral'
            : risk_pct > expected_loss_pct + 3
              ? 'danger'
              : risk_pct < expected_loss_pct - 2.5
                ? 'buy'
                : 'neutral';
    return {
        type,
        barrier,
        label,
        state,
        risk_pct,
        win_pct: total ? 100 - risk_pct : 0,
        msg:
            total < 100
                ? 'Collecting a full 100-tick sample'
                : state === 'danger'
                  ? 'Observed losses are above the baseline'
                  : state === 'buy'
                    ? 'Observed losses are below the baseline'
                    : 'Within the expected sample range',
    };
};

const SignalCardGrid = ({ cards, sample_size }: { cards: TSignalCard[]; sample_size: number }) => (
    <div className='dt-analyser__signal-grid signal-view-group'>
        {cards.map(card => (
            <article
                key={`${card.type}-${card.barrier}`}
                className={`dt-analyser__signal-card dt-analyser__signal-card--${card.state}`}
            >
                <div className='dt-analyser__signal-top'>
                    <Text as='h3' size='xs' weight='bold'>
                        {card.label}
                    </Text>
                    <span className='dt-analyser__signal-state'>
                        {card.state === 'buy'
                            ? 'ENTRY SIGNAL'
                            : card.state === 'danger'
                              ? 'HIGH RISK'
                              : sample_size < 100
                                ? 'SCANNING'
                                : 'NO EDGE'}
                    </span>
                </div>
                <Text as='p' size='xxs' className='dt-analyser__signal-message'>
                    {card.msg}
                </Text>
                <div className='dt-analyser__signal-metrics'>
                    <span>{card.win_metric_label || 'Observed win frequency'}</span>
                    <strong>{card.win_pct.toFixed(1)}%</strong>
                    <span>{card.risk_metric_label || 'Observed loss frequency'}</span>
                    <strong>{card.risk_pct.toFixed(1)}%</strong>
                </div>
            </article>
        ))}
    </div>
);

const DigitRadar = ({
    counts,
    sample_size,
    hottest,
    entry_gate,
    market_name,
}: {
    counts: number[];
    sample_size: number;
    hottest: number;
    entry_gate: TEntryGate | null;
}) => {
    const percentages = counts.map(count => (sample_size ? (count / sample_size) * 100 : 0));
    const target_digit = entry_gate?.digit ?? hottest;
    const maximum = percentages[target_digit] || 0;
    const point = (radius: number, digit: number) => {
        const angle = ((digit * 36 - 90) * Math.PI) / 180;
        return { x: 150 + radius * Math.cos(angle), y: 150 + radius * Math.sin(angle) };
    };

    return (
        <div className='dt-analyser__radar-wrap'>
            <div className='dt-analyser__radar-face'>
                <svg
                    className='dt-analyser__radar'
                    viewBox='0 0 300 300'
                    role='img'
                    aria-label='Live digit frequency radar'
                >
                    <circle cx='150' cy='150' r='112' />
                    <circle cx='150' cy='150' r='76' />
                    <circle cx='150' cy='150' r='40' />
                    {percentages.map((value, digit) => {
                        const start = point(40, digit);
                        const end = point(48 + (Math.min(value, 20) / 20) * 62, digit);
                        return (
                            <line
                                key={digit}
                                className={`dt-analyser__radar-ray${digit === target_digit ? ' dt-analyser__radar-ray--hot' : ''}`}
                                x1={start.x}
                                y1={start.y}
                                x2={end.x}
                                y2={end.y}
                            />
                        );
                    })}
                    <line
                        className={`dt-analyser__radar-needle${entry_gate?.passed ? ' dt-analyser__radar-needle--signal' : ''}`}
                        x1='150'
                        y1='150'
                        x2='150'
                        y2='48'
                        transform={`rotate(${target_digit * 36} 150 150)`}
                    />
                    <circle className='dt-analyser__radar-hub' cx='150' cy='150' r='6' />
                </svg>
                {percentages.map((value, digit) => {
                    const position = point(132, digit);
                    return (
                        <span
                            key={digit}
                            className={`dt-analyser__radar-label${digit === target_digit ? ' dt-analyser__radar-label--hot' : ''}`}
                            style={{ left: `${(position.x / 300) * 100}%`, top: `${(position.y / 300) * 100}%` }}
                        >
                            {digit}
                            <small>{value.toFixed(0)}%</small>
                        </span>
                    );
                })}
                <div className='dt-analyser__radar-hud' aria-live='polite'>
                    <span>{entry_gate?.passed ? 'GATE PASSED' : 'SCANNING'}</span>
                    <strong>
                        {target_digit} · {maximum.toFixed(1)}%
                    </strong>
                    <small>{sample_size}/100 recent ticks</small>
                </div>
            </div>
        </div>
    );
};

const Analyser = observer(() => {
    const history = useHistory();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [focus, setFocus] = React.useState<TTradeFocus>('even_odd');
    const [barrier, setBarrier] = React.useState(4);
    const [is_load_open, setIsLoadOpen] = React.useState(false);
    const [is_analysis_open, setIsAnalysisOpen] = React.useState(false);
    const [strategies, setStrategies] = React.useState<TSavedStrategy[]>(getSavedStrategies());
    const [follow_scan, setFollowScan] = React.useState(true);
    const [predictedNextTickDigit, setPredictedNextTickDigit] = React.useState('');

    React.useEffect(() => {
        if (!is_analysis_open) return undefined;
        const close_on_escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsAnalysisOpen(false);
        };
        window.addEventListener('keydown', close_on_escape);
        return () => window.removeEventListener('keydown', close_on_escape);
    }, [is_analysis_open]);
    const scan_10 = useDigitScan('1HZ10V', barrier, 0);
    const scan_25 = useDigitScan('1HZ25V', barrier, 0);
    const scan_50 = useDigitScan('1HZ50V', barrier, 0);
    const scan_75 = useDigitScan('1HZ75V', barrier, 0);
    const scan_100 = useDigitScan('1HZ100V', barrier, 0);
    const scans_by_symbol = {
        '1HZ10V': scan_10,
        '1HZ25V': scan_25,
        '1HZ50V': scan_50,
        '1HZ75V': scan_75,
        '1HZ100V': scan_100,
    };
    const { scan, quotes, next_digit_forecast, walk_forward, is_loading, error } =
        scans_by_symbol[symbol as keyof typeof scans_by_symbol];
    const possible_next_digits =
        next_digit_forecast?.probabilities
            .map((probability, digit) => ({ digit, probability }))
            .sort((left, right) => right.probability - left.probability)
            .slice(0, 3) || [];

    const qualified_market_signals = MARKETS.flatMap(market => {
        const market_scan = scans_by_symbol[market.symbol as keyof typeof scans_by_symbol];
        return Array.from({ length: 10 }, (_, digit) => {
            const gate = getEntryGate(market_scan.quotes, digit);
            return gate?.passed ? { symbol: market.symbol, market_name: market.name, gate } : null;
        }).filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);
    }).sort((a, b) => b.gate.short_pct - b.gate.long_pct - (a.gate.short_pct - a.gate.long_pct));
    const qualified_signal = qualified_market_signals[0] || null;
    const qualified_symbol = qualified_signal?.symbol;
    const qualified_digit = qualified_signal ? String(qualified_signal.gate.digit) : '';
    const all_markets_ready = Object.values(scans_by_symbol).every(market_scan => market_scan.scan.sample_size >= 100);
    const selected_gate =
        qualified_signal?.symbol === symbol ? qualified_signal.gate : getEntryGate(quotes, scan.hottest);
    const selected_market_name = MARKETS.find(market => market.symbol === symbol)?.name || symbol;

    React.useEffect(() => {
        if (follow_scan && qualified_symbol && symbol !== qualified_symbol) {
            setSymbol(qualified_symbol);
        }
    }, [follow_scan, qualified_symbol, symbol]);

    React.useEffect(() => {
        setPredictedNextTickDigit(qualified_digit);
    }, [qualified_digit]);

    const even_pct = pct(scan.even, scan.sample_size);
    const odd_pct = pct(scan.odd, scan.sample_size);
    const over_pct = pct(scan.over, scan.sample_size);
    const under_pct = pct(scan.under, scan.sample_size);
    const max_count = Math.max(...scan.counts, 1);

    const over_under_cards = React.useMemo(() => {
        const cards: TSignalCard[] = [];
        const total = scan.sample_size;
        const counts = scan.counts;
        for (let barrier_value = 0; barrier_value <= 8; barrier_value++) {
            const losing_count = counts.slice(0, barrier_value + 1).reduce((sum, count) => sum + count, 0);
            cards.push(
                makeSignalCard(
                    'OVER',
                    barrier_value,
                    `OVER ${barrier_value}`,
                    losing_count,
                    total,
                    ((barrier_value + 1) / 10) * 100
                )
            );
        }
        for (let barrier_value = 1; barrier_value <= 9; barrier_value++) {
            const losing_count = counts.slice(barrier_value).reduce((sum, count) => sum + count, 0);
            cards.push(
                makeSignalCard(
                    'UNDER',
                    barrier_value,
                    `UNDER ${barrier_value}`,
                    losing_count,
                    total,
                    ((10 - barrier_value) / 10) * 100
                )
            );
        }
        return cards;
    }, [scan.counts, scan.sample_size]);

    const even_odd_cards = React.useMemo(() => {
        const total = scan.sample_size;
        const even_count = scan.counts.filter((_, digit) => digit % 2 === 0).reduce((sum, count) => sum + count, 0);
        const odd_count = total - even_count;
        const even_frequency = total ? (even_count / total) * 100 : 0;
        const odd_frequency = total ? (odd_count / total) * 100 : 0;
        const makeParityCard = (type: 'EVEN' | 'ODD', target_frequency: number, opposite_frequency: number) => {
            const entry = total >= 100 && opposite_frequency >= 55;
            return {
                type,
                barrier: 0,
                label: type,
                state: (total < 100 ? 'neutral' : entry ? 'buy' : 'neutral') as TSignalCard['state'],
                risk_pct: opposite_frequency,
                win_pct: target_frequency,
                win_metric_label: `${type} frequency`,
                risk_metric_label: `${type === 'EVEN' ? 'ODD' : 'EVEN'} frequency`,
                msg:
                    total < 100
                        ? 'Collecting a full 100-tick sample'
                        : entry
                          ? `${type === 'EVEN' ? 'Odds' : 'Evens'} are overrepresented at ${opposite_frequency.toFixed(1)}%; this rule signals ${type}.`
                          : `${type} entry rule waits for the opposite parity to reach 55.0%.`,
            } satisfies TSignalCard;
        };
        return [
            makeParityCard('EVEN', even_frequency, odd_frequency),
            makeParityCard('ODD', odd_frequency, even_frequency),
        ];
    }, [scan.counts, scan.sample_size]);

    React.useEffect(() => {
        over_under_cards.forEach(card => {
            if ((card.type !== 'OVER' && card.type !== 'UNDER') || card.state !== 'danger') return;
            window.dispatchEvent(
                new CustomEvent('marketRiskAlert', {
                    detail: {
                        symbol,
                        barrierType: card.type,
                        barrierValue: card.barrier,
                        riskLevel: 'HIGH',
                        riskPct: Number(card.risk_pct.toFixed(1)),
                    },
                })
            );
        });
    }, [over_under_cards, symbol]);

    const lean =
        focus === 'even_odd'
            ? even_pct === odd_pct
                ? localize('Even and Odd are close in this sample')
                : even_pct > odd_pct
                  ? localize('Even has appeared more in this sample')
                  : localize('Odd has appeared more in this sample')
            : focus === 'over_under'
              ? over_pct === under_pct
                  ? localize('Over and Under are close in this sample')
                  : over_pct > under_pct
                    ? localize('Over {{barrier}} has appeared more in this sample', { barrier })
                    : localize('Under {{barrier}} has appeared more in this sample', { barrier })
              : localize('Matches and Differs are scanning all ten digits');

    const openTrade = () => {
        history.push(`${routes.index}?trade_type=${focus}&symbol=${symbol}`);
    };

    const openBotWithSignal = () => {
        queueBotParameters({
            symbol,
            mode: selected_gate?.passed ? 'match_diff' : focus,
            digit: selected_gate?.passed ? selected_gate.digit : scan.hottest,
            barrier,
        });
        history.push(routes.bot);
    };

    return (
        <div className='platform-dashboard dt-analyser' data-testid='dt_analyser'>
            <main className='platform-dashboard__main dt-analyser__content'>
                <header className='dt-analyser__command-bar'>
                    <div className='dt-analyser__command-left'>
                        <div className='dt-analyser__title'>
                            <Text as='h1' size='sm' weight='bold'>
                                Digit analyser
                            </Text>
                            <span className='dt-analyser__live-label'>5 LIVE MARKETS</span>
                        </div>
                        <label className='dt-analyser__market-select' aria-label='Market'>
                            <select
                                value={symbol}
                                onChange={event => {
                                    setFollowScan(false);
                                    setSymbol(event.target.value);
                                }}
                            >
                                {MARKETS.map(market => (
                                    <option key={market.symbol} value={market.symbol}>
                                        {market.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {!follow_scan && (
                            <button className='dt-analyser__follow' type='button' onClick={() => setFollowScan(true)}>
                                Follow scanner
                            </button>
                        )}
                        <div className='dt-analyser__focus' aria-label='Strategy type'>
                            {(
                                [
                                    ['even_odd', localize('Even/Odd')],
                                    ['over_under', localize('Over/Under')],
                                    ['match_diff', localize('Matches/Differs')],
                                ] as const
                            ).map(([id, label]) => (
                                <button
                                    key={id}
                                    type='button'
                                    className={classNames({ 'dt-analyser__focus--active': focus === id })}
                                    onClick={() => setFocus(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        {focus === 'over_under' && (
                            <label className='dt-analyser__barrier-select'>
                                <span>Barrier</span>
                                <select value={barrier} onChange={event => setBarrier(Number(event.target.value))}>
                                    {Array.from({ length: 9 }, (_, index) => index + 1).map(value => (
                                        <option key={value} value={value}>
                                            {value}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                        <div className='dt-analyser__quick-stats'>
                            <span>
                                Sample <strong>{scan.sample_size}</strong>
                            </span>
                            <span>
                                Latest <strong>{scan.latest}</strong>
                            </span>
                            <span>
                                Hottest <strong>{scan.hottest}</strong>
                            </span>
                            <span>
                                Coldest <strong>{scan.coldest}</strong>
                            </span>
                        </div>
                        <div className='dt-analyser__tools'>
                            <button type='button' onClick={() => setIsAnalysisOpen(true)}>
                                More analysis
                            </button>
                            <button type='button' onClick={() => setIsLoadOpen(true)}>
                                Quick strategies{strategies.length ? ` · ${strategies.length}` : ''}
                            </button>
                        </div>
                    </div>
                    <section
                        className={`dt-analyser__signal-hero${predictedNextTickDigit ? ' dt-analyser__signal-hero--active' : ''}`}
                        aria-live='polite'
                    >
                        <div>
                            <small>PREDICTED NEXT TICK · EXPERIMENTAL</small>
                            <strong>
                                {predictedNextTickDigit ? `DIGIT ${predictedNextTickDigit}` : 'NO QUALIFIED DIGIT'}
                            </strong>
                            <span>
                                {qualified_signal
                                    ? `4-gate sample match · ${qualified_signal.gate.long_pct.toFixed(1)}% · ${qualified_signal.market_name}`
                                    : all_markets_ready
                                      ? 'No current four-gate match'
                                      : 'Collecting live samples across five markets'}
                            </span>
                        </div>
                        <div className='dt-analyser__hero-actions'>
                            <Button primary small onClick={openBotWithSignal} disabled={scan.sample_size < 100}>
                                <Localize i18n_default_text='Apply to Bot Builder' />
                            </Button>
                            <Button secondary small onClick={openTrade}>
                                <Localize i18n_default_text='Open in Manual Trade' />
                            </Button>
                        </div>
                        <small className='dt-analyser__disclaimer'>
                            Recent tick statistics are experimental and cannot guarantee the next tick.
                        </small>
                    </section>
                </header>

                {error && (
                    <Text size='xs' className='dt-analyser__error'>
                        {error}
                    </Text>
                )}
                {!follow_scan && qualified_signal && qualified_signal.symbol !== symbol && (
                    <div className='dt-analyser__scan-notice' role='status'>
                        Scanner found a four-check sample on {qualified_signal.market_name}, digit{' '}
                        {qualified_signal.gate.digit}. Select Follow scanner to view it.
                    </div>
                )}

                <div className='dt-analyser__workstation'>
                    <section className='dt-analyser__panel dt-analyser__visual-panel'>
                        <div className='dt-analyser__section-heading'>
                            <h2>LIVE DISTRIBUTION</h2>
                            <span>
                                {scan.sample_size}/100 ticks · {selected_market_name}
                            </span>
                        </div>
                        {is_loading && !scan.sample_size ? (
                            <Text size='xs'>Loading the last 100 ticks…</Text>
                        ) : (
                            <>
                                <div className='dt-analyser__chart-radar'>
                                    <div className='dt-analyser__chart-wrap'>
                                        <div className='dt-analyser__digits'>
                                            {scan.counts.map((count, digit) => (
                                                <div key={digit} className='dt-analyser__digit'>
                                                    <span
                                                        className={`dt-analyser__bar${digit === scan.hottest ? ' dt-analyser__bar--hot' : ''}`}
                                                        style={{ height: `${Math.max(5, (count / max_count) * 78)}px` }}
                                                    />
                                                    <b>{digit}</b>
                                                    <small>{pct(count, scan.sample_size).toFixed(0)}%</small>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <DigitRadar
                                        counts={scan.counts}
                                        sample_size={scan.sample_size}
                                        hottest={scan.hottest}
                                        entry_gate={selected_gate}
                                    />
                                </div>
                            </>
                        )}
                    </section>

                    <section className='dt-analyser__panel dt-analyser__matrix-panel'>
                        <div className='dt-analyser__section-heading'>
                            <div>
                                <h2>
                                    {focus === 'match_diff'
                                        ? 'MATCHES / DIFFERS MATRIX'
                                        : focus === 'over_under'
                                          ? 'OVER / UNDER MONITOR'
                                          : 'EVEN / ODD MONITOR'}
                                </h2>
                                <p>
                                    {focus === 'match_diff'
                                        ? 'All ten digits · sample frequencies, not payout odds'
                                        : focus === 'over_under'
                                          ? 'Over/under barriers · sample frequencies, not payout odds'
                                          : 'Even/odd outcomes · sample frequencies, not payout odds'}
                                </p>
                            </div>
                            <span>{scan.sample_size}/100</span>
                        </div>
                        {focus === 'match_diff' ? (
                            <div className='dt-analyser__digit-matrix'>
                                {scan.counts.map((count, digit) => {
                                    const frequency = pct(count, scan.sample_size);
                                    const digit_gate = getEntryGate(quotes, digit);
                                    const entry = digit_gate?.passed === true;
                                    return (
                                        <article
                                            key={digit}
                                            className={`dt-analyser__matrix-card${entry ? ' dt-analyser__matrix-card--entry' : ''}`}
                                        >
                                            <div className='dt-analyser__matrix-card-head'>
                                                <strong>DIGIT {digit}</strong>
                                                <span className={entry ? 'dt-analyser__entry-badge' : ''}>
                                                    {entry ? 'ENTRY SIGNAL' : 'NO EDGE'}
                                                </span>
                                            </div>
                                            <div>
                                                <span>Differs frequency</span>
                                                <strong>{(100 - frequency).toFixed(1)}%</strong>
                                            </div>
                                            <div>
                                                <span>Matches frequency</span>
                                                <strong>{frequency.toFixed(1)}%</strong>
                                            </div>
                                            {entry && <small>4 recent-sample gates passed</small>}
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className='dt-analyser__secondary-monitor'>
                                <div className='dt-analyser__section-heading'>
                                    <h3>{focus === 'over_under' ? 'OVER / UNDER BARRIERS' : 'PARITY SUMMARY'}</h3>
                                    {focus === 'over_under' && <span>18 evaluated</span>}
                                </div>
                                <SignalCardGrid
                                    cards={focus === 'over_under' ? over_under_cards : even_odd_cards}
                                    sample_size={scan.sample_size}
                                />
                            </div>
                        )}
                    </section>
                </div>

            </main>

            {is_analysis_open && (
                <div className='dt-analyser__modal-backdrop' onClick={() => setIsAnalysisOpen(false)} role='presentation'>
                    <section
                        className='dt-analyser__analysis-modal'
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='dt-analyser-analysis-title'
                        onClick={event => event.stopPropagation()}
                    >
                        <header className='dt-analyser__analysis-header'>
                            <div>
                                <h2 id='dt-analyser-analysis-title'>More analysis</h2>
                                <p>{selected_market_name} · {scan.sample_size}/100 recent ticks</p>
                            </div>
                            <button type='button' onClick={() => setIsAnalysisOpen(false)} aria-label='Close analysis'>
                                ×
                            </button>
                        </header>
                        <div className='dt-analyser__analysis-content'>
                            <section className='dt-analyser__forecast' aria-live='polite'>
                                <div className='dt-analyser__forecast-heading'>
                                    <div>
                                        <h3>Experimental next-digit estimate</h3>
                                        <p>Historical transitions only; not a dependable next-tick forecast.</p>
                                    </div>
                                    <span>{next_digit_forecast?.transitionSamples || 0} transitions</span>
                                </div>
                                {next_digit_forecast ? (
                                    <>
                                        <div className='dt-analyser__estimate-line'>
                                            <span>Model top estimate</span>
                                            <strong>{next_digit_forecast.digit}</strong>
                                            <span>
                                                {possible_next_digits[0]
                                                    ? `${(possible_next_digits[0].probability * 100).toFixed(1)}%`
                                                    : '—'}
                                            </span>
                                        </div>
                                        <div className='dt-analyser__forecast-digits'>
                                            {possible_next_digits.map(({ digit, probability }) => (
                                                <span key={digit}>
                                                    Digit {digit} <strong>{(probability * 100).toFixed(1)}%</strong>
                                                </span>
                                            ))}
                                        </div>
                                        <div className='dt-analyser__forecast-score'>
                                            <span>Walk-forward accuracy ({walk_forward.matches.observations} forecasts)</span>
                                            <strong>{(walk_forward.matches.modelAccuracy * 100).toFixed(1)}%</strong>
                                            <span>
                                                Common-digit baseline {(walk_forward.matches.baselineAccuracy * 100).toFixed(1)}% · Uniform chance 10%
                                            </span>
                                        </div>
                                    </>
                                ) : (
                                    <p className='dt-analyser__note'>Collecting ticks to evaluate transition estimates.</p>
                                )}
                            </section>
                            <section className='dt-analyser__analysis-detail'>
                                <h3>Sample and signal checks</h3>
                                <p>{lean}</p>
                                <strong>
                                    {scan.sample_size < 100
                                        ? 'Collecting a full 100-tick sample'
                                        : selected_gate?.passed
                                          ? `Four-check sample gate passed for digit ${selected_gate.digit}`
                                          : 'Four-check sample gate not passed'}
                                </strong>
                                {selected_gate && (
                                    <div className='dt-analyser__gate-details'>
                                        <span>100-tick {selected_gate.long_pct.toFixed(1)}% (≥12.5%)</span>
                                        <span>25-tick {selected_gate.short_pct.toFixed(1)}% (must rise)</span>
                                        <span>Last 5: {selected_gate.recent_hits} hits (≥2)</span>
                                        <span>
                                            Neighbors {selected_gate.left_pct.toFixed(1)}% / {selected_gate.right_pct.toFixed(1)}% (≥11%)
                                        </span>
                                    </div>
                                )}
                            </section>
                        </div>
                    </section>
                </div>
            )}

            <LoadStrategyModal
                is_open={is_load_open}
                onClose={() => {
                    setIsLoadOpen(false);
                    setStrategies(getSavedStrategies());
                }}
                onLoaded={() => history.push(routes.bot)}
            />
        </div>
    );
});

export default Analyser;
