import React from 'react';
import { useHistory } from 'react-router-dom';

import { queueWorkspaceXml, routes } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';

import { createFreeBotXml, MATECH_BOT_TEMPLATES } from './matech-bot-templates';

type TFreeBot = {
    id: string;
    name: string;
    description: string;
    tag: string;
    xml?: string;
    marketLabel?: string;
};

const free_bots: TFreeBot[] = [
    {
        id: 'over-4',
        name: 'Digit Over 4',
        description: 'A last-digit Over strategy with built-in session limits and capped Martingale recovery.',
        tag: 'OVER / UNDER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'overunder',
            purchaseType: 'DIGITOVER',
            duration: 1,
            barrier: 4,
        }),
    },
    {
        id: 'under-5',
        name: 'Digit Under 5',
        description: 'A last-digit Under strategy with a barrier of 5, session limits, and capped Martingale recovery.',
        tag: 'OVER / UNDER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'overunder',
            purchaseType: 'DIGITUNDER',
            duration: 1,
            barrier: 5,
        }),
    },
    {
        id: 'even',
        name: 'Even Digit',
        description: 'Trades Even on Volatility 100 (1s) with session limits and capped Martingale recovery.',
        tag: 'EVEN / ODD',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'evenodd',
            purchaseType: 'DIGITEVEN',
            duration: 1,
        }),
    },
    {
        id: 'odd',
        name: 'Odd Digit',
        description: 'Trades Odd on Volatility 100 (1s) with session limits and capped Martingale recovery.',
        tag: 'EVEN / ODD',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'evenodd',
            purchaseType: 'DIGITODD',
            duration: 1,
        }),
    },
    {
        id: 'match-0',
        name: 'Match Digit 0',
        description: 'Matches the last digit 0 with session limits and capped Martingale recovery.',
        tag: 'MATCH / DIFFER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'matchesdiffers',
            purchaseType: 'DIGITMATCH',
            duration: 1,
            barrier: 0,
        }),
    },
    {
        id: 'match-7',
        name: 'Match Digit 7',
        description: 'Matches the last digit 7 with session limits and capped Martingale recovery.',
        tag: 'MATCH / DIFFER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'matchesdiffers',
            purchaseType: 'DIGITMATCH',
            duration: 1,
            barrier: 7,
        }),
    },
    {
        id: 'over-2',
        name: 'Digit Over 2',
        description: 'A lower-barrier Over strategy with session limits and capped Martingale recovery.',
        tag: 'OVER / UNDER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'overunder',
            purchaseType: 'DIGITOVER',
            duration: 1,
            barrier: 2,
        }),
    },
    {
        id: 'under-8',
        name: 'Digit Under 8',
        description: 'A higher-barrier Under strategy with session limits and capped Martingale recovery.',
        tag: 'OVER / UNDER',
        xml: createFreeBotXml({
            symbol: '1HZ100V',
            category: 'digits',
            tradeType: 'overunder',
            purchaseType: 'DIGITUNDER',
            duration: 1,
            barrier: 8,
        }),
    },
    ...MATECH_BOT_TEMPLATES.map(bot => ({ ...bot })),
];

const strategy_packs: TFreeBot[] = [
    {
        ...free_bots[0],
        id: 'pack-over-under',
        name: 'Over & Under Starter Pack',
        description: 'Load the Digit Over 4 template and adjust its barrier in Bot Builder.',
    },
    {
        ...free_bots[2],
        id: 'pack-even-odd',
        name: 'Even & Odd Starter Pack',
        description: 'Load the Even Digit template and switch contract type in Bot Builder.',
    },
    {
        ...free_bots[4],
        id: 'pack-match',
        name: 'Match Digit Starter Pack',
        description: 'Load the Match Digit 0 template and choose your prediction digit.',
    },
];

const wealth_providers: TFreeBot[] = [...strategy_packs, ...MATECH_BOT_TEMPLATES.map(bot => ({ ...bot }))];

const strategyData = (bot: TFreeBot) => bot.xml || '';

const FreeBots = () => {
    const history = useHistory();
    const [tab, setTab] = React.useState<'bots' | 'providers'>('bots');
    const [copy_status, setCopyStatus] = React.useState('');
    const [is_fast, setIsFast] = React.useState(bot_store.speed === 'fast');
    const items = tab === 'bots' ? free_bots : wealth_providers;

    const loadBot = (bot: TFreeBot) => {
        if (!bot.xml) return;
        queueWorkspaceXml(bot.xml);
        history.push(routes.bot);
    };

    const copyBot = async (bot: TFreeBot) => {
        try {
            await navigator.clipboard.writeText(strategyData(bot));
            setCopyStatus(`${bot.name} copied`);
        } catch {
            setCopyStatus('Clipboard access is unavailable in this browser.');
        }
    };

    const downloadBot = (bot: TFreeBot) => {
        const content = strategyData(bot);
        const file = new Blob([content], { type: 'text/xml' });
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${bot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xml`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const toggleExecutionSpeed = () => {
        const next_is_fast = !is_fast;
        setIsFast(next_is_fast);
        bot_store.setSpeed(next_is_fast ? 'fast' : 'normal');
    };

    return (
        <div className='free-bots-page' data-testid='dt_free_bots_page'>
            <main className='free-bots-page__main'>
                <div className='free-bots-page__tabs' role='tablist' aria-label='Bot collections'>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'bots'}
                        className={tab === 'bots' ? 'is-active' : ''}
                        onClick={() => setTab('bots')}
                    >
                        <span className='free-bots-page__tab-icon' aria-hidden='true'>
                            ▱
                        </span>
                        <Localize i18n_default_text='Free Bots' />
                        <span className='free-bots-page__count'>{free_bots.length}</span>
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={tab === 'providers'}
                        className={tab === 'providers' ? 'is-active' : ''}
                        onClick={() => setTab('providers')}
                    >
                        <span className='free-bots-page__tab-icon' aria-hidden='true'>
                            ▱
                        </span>
                        <Localize i18n_default_text='Wealth Providers' />
                        <span className='free-bots-page__count'>{wealth_providers.length}</span>
                    </button>
                </div>

                <section
                    className='free-bots-page__grid'
                    aria-label={tab === 'bots' ? 'Free bots' : 'Wealth provider strategies'}
                >
                    {items.map((bot, index) => (
                        <article
                            className={`free-bots-page__card${tab === 'bots' && index === 0 ? ' free-bots-page__card--featured' : ''}`}
                            key={bot.id}
                        >
                            <div className='free-bots-page__card-heading'>
                                <span className='free-bots-page__tag'>
                                    <Localize i18n_default_text={tab === 'bots' ? 'Free Bots' : 'Wealth Providers'} />
                                </span>
                                {tab === 'bots' && index === 0 && (
                                    <span className='free-bots-page__featured'>
                                        ★ <Localize i18n_default_text='Featured' />
                                    </span>
                                )}
                            </div>
                            <div className='free-bots-page__title-row'>
                                <h2 title={bot.name}>{bot.name}</h2>
                                <button
                                    type='button'
                                    className='free-bots-page__icon-button free-bots-page__copy'
                                    onClick={() => {
                                        copyBot(bot);
                                    }}
                                    title='Copy bot data'
                                    aria-label={`Copy ${bot.name}`}
                                >
                                    <svg viewBox='0 0 24 24' aria-hidden='true'>
                                        <rect x='8' y='7' width='12' height='14' rx='2' />
                                        <path d='M16 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3' />
                                    </svg>
                                </button>
                            </div>
                            <p>{bot.description || 'General trading strategy.'}</p>
                            <div className='free-bots-page__card-actions'>
                                <button type='button' className='free-bots-page__load' onClick={() => loadBot(bot)}>
                                    <span>
                                        <Localize i18n_default_text='Load Bot' />
                                    </span>
                                    <span className='free-bots-page__download-icon' aria-hidden='true'>
                                        ⇩
                                    </span>
                                </button>
                                <button
                                    type='button'
                                    className='free-bots-page__download'
                                    onClick={() => downloadBot(bot)}
                                    title='Download bot'
                                    aria-label={`Download ${bot.name}`}
                                >
                                    <svg viewBox='0 0 24 24' aria-hidden='true'>
                                        <path d='M12 3v12m0 0 5-5m-5 5-5-5M4 18v3h16v-3' />
                                    </svg>
                                </button>
                            </div>
                        </article>
                    ))}
                </section>
                <p className='free-bots-page__copy-status' role='status' aria-live='polite'>
                    {copy_status}
                </p>
            </main>

            <div className='free-bots-page__runbar'>
                <button type='button' className='free-bots-page__run' onClick={() => history.push(routes.bot)}>
                    <span aria-hidden='true'>▶</span>
                    <Localize i18n_default_text='Run' />
                </button>
                <div className='free-bots-page__execution'>
                    <span>
                        <Localize i18n_default_text='Execution' />
                    </span>
                    <strong>{is_fast ? 'FAST' : 'NORMAL'}</strong>
                </div>
                <button
                    type='button'
                    className={`free-bots-page__speed-toggle${is_fast ? ' is-fast' : ''}`}
                    onClick={toggleExecutionSpeed}
                    aria-label='Toggle fast execution'
                    aria-pressed={is_fast}
                >
                    <span />
                </button>
            </div>
        </div>
    );
};

export default FreeBots;
