import React from 'react';
import { useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { Button, Text } from '@deriv/components';
import { StandaloneFileChartColumnRegularIcon } from '@deriv/quill-icons';
import { deleteStrategy, getSavedStrategies, queueWorkspaceXml, routes, TSavedStrategy } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from '../Dashboard/load-strategy-modal';
import { pct } from './digit-scan';
import useDigitScan from './use-digit-scan';

const MARKETS = [
    { symbol: '1HZ10V', name: 'Volatility 10 (1s)' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s)' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s)' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s)' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s)' },
    { symbol: 'R_10', name: 'Volatility 10 Index' },
    { symbol: 'R_25', name: 'Volatility 25 Index' },
    { symbol: 'R_50', name: 'Volatility 50 Index' },
    { symbol: 'R_75', name: 'Volatility 75 Index' },
    { symbol: 'R_100', name: 'Volatility 100 Index' },
];

type TTradeFocus = 'even_odd' | 'over_under' | 'match_diff';

type TSignalCard = {
    type: 'OVER' | 'UNDER' | 'EVEN' | 'ODD' | 'MATCHES' | 'DIFFERS';
    barrier: number;
    label: string;
    state: 'buy' | 'danger' | 'neutral';
    risk_pct: number;
    win_pct: number;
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
        win_pct: 100 - risk_pct,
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

const Analyser = observer(() => {
    const history = useHistory();
    const [symbol, setSymbol] = React.useState('1HZ100V');
    const [focus, setFocus] = React.useState<TTradeFocus>('even_odd');
    const [barrier, setBarrier] = React.useState(4);
    const [match_digit, setMatchDigit] = React.useState(0);
    const [is_load_open, setIsLoadOpen] = React.useState(false);
    const [strategies, setStrategies] = React.useState<TSavedStrategy[]>(getSavedStrategies());
    const { scan, is_loading, error } = useDigitScan(symbol, barrier, match_digit);

    const refreshStrategies = () => setStrategies(getSavedStrategies());

    const even_pct = pct(scan.even, scan.sample_size);
    const odd_pct = pct(scan.odd, scan.sample_size);
    const over_pct = pct(scan.over, scan.sample_size);
    const under_pct = pct(scan.under, scan.sample_size);
    const match_pct = pct(scan.matches, scan.sample_size);
    const max_count = Math.max(...scan.counts, 1);

    const signal_cards = React.useMemo(() => {
        const cards: TSignalCard[] = [];
        const total = scan.sample_size;
        const counts = scan.counts;
        if (!total) return cards;

        if (focus === 'over_under') {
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
        } else if (focus === 'even_odd') {
            const even_count = counts.filter((_, digit) => digit % 2 === 0).reduce((sum, count) => sum + count, 0);
            cards.push(makeSignalCard('EVEN', 0, 'EVEN', total - even_count, total, 50));
            cards.push(makeSignalCard('ODD', 0, 'ODD', even_count, total, 50));
        } else {
            const match_count = counts[match_digit] || 0;
            cards.push(
                makeSignalCard('MATCHES', match_digit, `MATCH ${match_digit}`, total - match_count, total, 90),
                makeSignalCard('DIFFERS', match_digit, `DIFFER ${match_digit}`, match_count, total, 10)
            );
        }
        return cards;
    }, [focus, match_digit, scan.counts, scan.sample_size]);

    React.useEffect(() => {
        signal_cards.forEach(card => {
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
    }, [signal_cards, symbol]);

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
              : localize('Digit {{digit}} matched {{pct}}% of this sample', {
                    digit: match_digit,
                    pct: match_pct,
                });

    const openTrade = () => {
        history.push(`${routes.index}?trade_type=${focus}&symbol=${symbol}`);
    };

    const openStrategy = (strategy: TSavedStrategy) => {
        queueWorkspaceXml(strategy.xml);
        history.push(routes.bot);
    };

    return (
        <div className='platform-dashboard dt-analyser' data-testid='dt_analyser'>
            <main className='platform-dashboard__main dt-analyser__content'>
                <div className='dt-analyser__intro'>
                    <span className='platform-dashboard__card-icon'>
                        <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />
                    </span>
                    <div>
                        <Text as='h1' size='sm' weight='bold'>
                            <Localize i18n_default_text='Digit analyser' />
                        </Text>
                        <Text as='p' size='xs' className='platform-dashboard__subtitle'>
                            <Localize i18n_default_text='A standalone page for last-digit counts on Volatility markets, and for strategies you import. This is recent-tick statistics — not a next-tick guarantee.' />
                        </Text>
                    </div>
                </div>

                <div className='dt-analyser__overview-grid'>
                    <section className='dt-analyser__panel'>
                        <div className='dt-analyser__controls'>
                            <label>
                                <Text size='xxs' weight='bold'>
                                    <Localize i18n_default_text='Market' />
                                </Text>
                                <select value={symbol} onChange={event => setSymbol(event.target.value)}>
                                    {MARKETS.map(market => (
                                        <option key={market.symbol} value={market.symbol}>
                                            {market.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <div className='dt-analyser__focus'>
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
                                <label>
                                    <Text size='xxs' weight='bold'>
                                        <Localize i18n_default_text='Barrier' />
                                    </Text>
                                    <select value={barrier} onChange={event => setBarrier(Number(event.target.value))}>
                                        {Array.from({ length: 9 }, (_, index) => index + 1).map(value => (
                                            <option key={value} value={value}>
                                                {value}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {focus === 'match_diff' && (
                                <label>
                                    <Text size='xxs' weight='bold'>
                                        <Localize i18n_default_text='Digit' />
                                    </Text>
                                    <select
                                        value={match_digit}
                                        onChange={event => setMatchDigit(Number(event.target.value))}
                                    >
                                        {Array.from({ length: 10 }, (_, index) => (
                                            <option key={index} value={index}>
                                                {index}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                        </div>

                        {error && (
                            <Text size='xs' className='dt-analyser__error'>
                                {error}
                            </Text>
                        )}
                        {is_loading && !scan.sample_size ? (
                            <Text size='xs'>
                                <Localize i18n_default_text='Loading the last 100 ticks…' />
                            </Text>
                        ) : (
                            <>
                                <div className='dt-analyser__stats'>
                                    <article>
                                        <Text size='xxs'>
                                            <Localize i18n_default_text='Sample' />
                                        </Text>
                                        <Text size='sm' weight='bold'>
                                            {scan.sample_size}
                                        </Text>
                                    </article>
                                    <article>
                                        <Text size='xxs'>
                                            <Localize i18n_default_text='Latest digit' />
                                        </Text>
                                        <Text size='sm' weight='bold'>
                                            {scan.latest}
                                        </Text>
                                    </article>
                                    <article>
                                        <Text size='xxs'>
                                            <Localize i18n_default_text='Hottest' />
                                        </Text>
                                        <Text size='sm' weight='bold'>
                                            {scan.hottest}
                                        </Text>
                                    </article>
                                    <article>
                                        <Text size='xxs'>
                                            <Localize i18n_default_text='Coldest' />
                                        </Text>
                                        <Text size='sm' weight='bold'>
                                            {scan.coldest}
                                        </Text>
                                    </article>
                                </div>

                                <div className='dt-analyser__digits'>
                                    {scan.counts.map((count, digit) => (
                                        <div key={digit} className='dt-analyser__digit'>
                                            <span
                                                className='dt-analyser__bar'
                                                style={{ height: `${Math.max(8, (count / max_count) * 88)}px` }}
                                            />
                                            <Text size='xs' weight='bold'>
                                                {digit}
                                            </Text>
                                            <Text size='xxs'>{pct(count, scan.sample_size)}%</Text>
                                        </div>
                                    ))}
                                </div>

                                <Text as='p' size='xs' weight='bold'>
                                    {lean}
                                </Text>
                                <Text as='p' size='xxs' className='dt-analyser__note'>
                                    <Localize i18n_default_text='Live ticks keep updating this sample. Past frequency does not mean the next contract will follow it.' />
                                </Text>

                                <div className='dt-analyser__actions'>
                                    <Button secondary small onClick={openTrade}>
                                        <Localize i18n_default_text='Open this market on Trade' />
                                    </Button>
                                </div>
                            </>
                        )}
                    </section>

                    <section className='dt-analyser__panel dt-analyser__signals'>
                        <div className='dt-analyser__signals-heading'>
                            <div>
                                <Text as='h2' size='xs' weight='bold'>
                                    {focus === 'even_odd' ? (
                                        <Localize i18n_default_text='Even / Odd sample monitor' />
                                    ) : focus === 'match_diff' ? (
                                        <Localize i18n_default_text='Matches / Differs sample monitor' />
                                    ) : (
                                        <Localize i18n_default_text='Over / Under sample monitor' />
                                    )}
                                </Text>
                                <Text as='p' size='xxs' className='dt-analyser__note'>
                                    {focus === 'even_odd' ? (
                                        <Localize i18n_default_text='Observed Even and Odd loss frequencies compared with the 50% baseline.' />
                                    ) : focus === 'match_diff' ? (
                                        <Localize i18n_default_text='Observed Matches and Differs loss frequencies compared with their baselines.' />
                                    ) : (
                                        <Localize i18n_default_text='All 18 barriers evaluated against the current last-digit sample.' />
                                    )}
                                </Text>
                            </div>
                            <span className='dt-analyser__sample-count'>{scan.sample_size}/100 ticks</span>
                        </div>
                        <div className='dt-analyser__signal-grid'>
                            {signal_cards.map(card => (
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
                                                ? 'BELOW BASELINE'
                                                : card.state === 'danger'
                                                  ? 'ABOVE BASELINE'
                                                  : scan.sample_size < 100
                                                    ? 'SCANNING'
                                                    : 'NEAR BASELINE'}
                                        </span>
                                    </div>
                                    <Text as='p' size='xxs' className='dt-analyser__signal-message'>
                                        {card.msg}
                                    </Text>
                                    <div className='dt-analyser__signal-metrics'>
                                        <span>Observed win frequency</span>
                                        <strong>{card.win_pct.toFixed(1)}%</strong>
                                        <span>Observed loss frequency</span>
                                        <strong>{card.risk_pct.toFixed(1)}%</strong>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                </div>

                <section className='dt-analyser__panel'>
                    <Text as='h2' size='xs' weight='bold'>
                        <Localize i18n_default_text='Your strategies' />
                    </Text>
                    <Text as='p' size='xs' className='dt-analyser__note'>
                        <Localize i18n_default_text='Add XML strategies you get, then open them in Bot Builder. Saved copies stay on this device.' />
                    </Text>
                    <div className='dt-analyser__actions'>
                        <Button primary small onClick={() => setIsLoadOpen(true)}>
                            <Localize i18n_default_text='Add strategy' />
                        </Button>
                        <Button secondary small onClick={() => history.push(routes.bot)}>
                            <Localize i18n_default_text='Open Bot Builder' />
                        </Button>
                    </div>
                    {strategies.length ? (
                        <ul className='dt-analyser__strategy-list'>
                            {strategies.map(strategy => (
                                <li key={strategy.id}>
                                    <button type='button' onClick={() => openStrategy(strategy)}>
                                        <Text size='xs' weight='bold'>
                                            {strategy.name}
                                        </Text>
                                        <Text size='xxs'>{new Date(strategy.updated_at).toLocaleString()}</Text>
                                    </button>
                                    <button
                                        type='button'
                                        className='dt-analyser__delete'
                                        onClick={() => {
                                            deleteStrategy(strategy.id);
                                            refreshStrategies();
                                        }}
                                    >
                                        <Localize i18n_default_text='Remove' />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Text size='xs' className='dt-analyser__note'>
                            <Localize i18n_default_text='No saved strategies yet. Add an XML file to keep it here.' />
                        </Text>
                    )}
                </section>
            </main>

            <LoadStrategyModal
                is_open={is_load_open}
                onClose={() => {
                    setIsLoadOpen(false);
                    refreshStrategies();
                }}
                onLoaded={() => history.push(routes.bot)}
            />
        </div>
    );
});

export default Analyser;
