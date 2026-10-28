import React from 'react';
import { useHistory } from 'react-router-dom';

import { queueBotParameters, queueQuickStrategy, queueWorkspaceXml, routes, TPendingBotParameters } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';

import { MATECH_BOT_TEMPLATES } from './matech-bot-templates';

type TFreeBot = {
    id: string;
    name: string;
    description: string;
    parameters?: TPendingBotParameters;
    tag: string;
    xml?: string;
    marketLabel?: string;
};

const free_bots: TFreeBot[] = [
    {
        id: 'over-4',
        name: 'Digit Over 4',
        description: 'A simple last-digit Over strategy for synthetic indices.',
        tag: 'OVER / UNDER',
        parameters: { symbol: '1HZ100V', mode: 'over_under', digit: 4, barrier: 4 },
    },
    {
        id: 'under-5',
        name: 'Digit Under 5',
        description: 'A starter Under strategy with a barrier set to 5.',
        tag: 'OVER / UNDER',
        parameters: { symbol: '1HZ100V', mode: 'over_under', digit: 5, barrier: 5, over_under_direction: 'under' },
    },
    {
        id: 'even',
        name: 'Even Digit',
        description: 'Trade the Even contract on Volatility 100 (1s).',
        tag: 'EVEN / ODD',
        parameters: { symbol: '1HZ100V', mode: 'even_odd', digit: 2, barrier: 2 },
    },
    {
        id: 'odd',
        name: 'Odd Digit',
        description: 'Trade the Odd contract on Volatility 100 (1s).',
        tag: 'EVEN / ODD',
        parameters: { symbol: '1HZ100V', mode: 'even_odd', digit: 3, barrier: 3 },
    },
    {
        id: 'match-0',
        name: 'Match Digit 0',
        description: 'A Digit Match template set to predict the last digit 0.',
        tag: 'MATCH / DIFFER',
        parameters: { symbol: '1HZ100V', mode: 'match_diff', digit: 0, barrier: 0 },
    },
    {
        id: 'match-7',
        name: 'Match Digit 7',
        description: 'A Digit Match template set to predict the last digit 7.',
        tag: 'MATCH / DIFFER',
        parameters: { symbol: '1HZ100V', mode: 'match_diff', digit: 7, barrier: 7 },
    },
    {
        id: 'over-2',
        name: 'Digit Over 2',
        description: 'A lower barrier Over template for exploring digit contracts.',
        tag: 'OVER / UNDER',
        parameters: { symbol: '1HZ100V', mode: 'over_under', digit: 2, barrier: 2 },
    },
    {
        id: 'under-8',
        name: 'Digit Under 8',
        description: 'A higher barrier Under template for exploring digit contracts.',
        tag: 'OVER / UNDER',
        parameters: { symbol: '1HZ100V', mode: 'over_under', digit: 8, barrier: 8, over_under_direction: 'under' },
    },
    ...MATECH_BOT_TEMPLATES.map(bot => ({
        ...bot,
    })),
];

const strategy_packs: TFreeBot[] = [
    { ...free_bots[0], id: 'pack-over-under', name: 'Over & Under Starter Pack', description: 'Load the Digit Over 4 template and adjust its barrier in Bot Builder.' },
    { ...free_bots[2], id: 'pack-even-odd', name: 'Even & Odd Starter Pack', description: 'Load the Even Digit template and switch contract type in Bot Builder.' },
    { ...free_bots[4], id: 'pack-match', name: 'Match Digit Starter Pack', description: 'Load the Match Digit 0 template and choose your prediction digit.' },
];

const FreeBots = () => {
    const history = useHistory();
    const [tab, setTab] = React.useState<'bots' | 'packs'>('bots');
    const [query, setQuery] = React.useState('');
    const items = tab === 'bots' ? free_bots : strategy_packs;
    const filtered_items = items.filter(bot => `${bot.name} ${bot.tag} ${bot.description}`.toLowerCase().includes(query.toLowerCase()));

    const loadBot = (bot: TFreeBot) => {
        if (bot.xml) {
            queueWorkspaceXml(bot.xml);
            history.push(routes.bot);
            return;
        }
        if (!bot.parameters) return;
        queueQuickStrategy();
        queueBotParameters(bot.parameters);
        history.push(routes.bot);
    };

    return (
        <div className='free-bots-page' data-testid='dt_free_bots_page'>
            <main className='free-bots-page__main'>
                <div className='free-bots-page__heading'>
                    <div>
                        <p className='free-bots-page__eyebrow'><Localize i18n_default_text='MATECH TRADERS' /></p>
                        <h1><Localize i18n_default_text='Free Bots' /></h1>
                        <p className='free-bots-page__subtitle'><Localize i18n_default_text='Pick a ready-made strategy, load it into Bot Builder, and make it your own.' /></p>
                    </div>
                    <div className='free-bots-page__free-badge'>✓ <Localize i18n_default_text='Free to load' /></div>
                </div>

                <div className='free-bots-page__tabs' role='tablist' aria-label='Bot collections'>
                    <button type='button' role='tab' aria-selected={tab === 'bots'} className={tab === 'bots' ? 'is-active' : ''} onClick={() => setTab('bots')}>
                        <span aria-hidden='true'>▱</span> <Localize i18n_default_text='Free Bots' /> <span className='free-bots-page__count'>{free_bots.length}</span>
                    </button>
                    <button type='button' role='tab' aria-selected={tab === 'packs'} className={tab === 'packs' ? 'is-active' : ''} onClick={() => setTab('packs')}>
                        <span aria-hidden='true'>▱</span> <Localize i18n_default_text='Starter Packs' /> <span className='free-bots-page__count'>{strategy_packs.length}</span>
                    </button>
                </div>

                <div className='free-bots-page__content'>
                    <section className='free-bots-page__catalog' aria-label='Available free strategies'>
                        <label className='free-bots-page__search'>
                            <span aria-hidden='true'>⌕</span>
                            <input value={query} onChange={event => setQuery(event.target.value)} placeholder='Search bots' aria-label='Search bots' />
                        </label>
                        <div className='free-bots-page__grid'>
                            {filtered_items.map(bot => (
                                <article className='free-bots-page__card' key={bot.id}>
                                    <span className='free-bots-page__tag'>{bot.tag}</span>
                                    <h2>{bot.name}</h2>
                                    <p>{bot.description}</p>
                                    <div className='free-bots-page__meta'><span>◈ {bot.marketLabel || 'Volatility 100 (1s)'}</span><span>Free</span></div>
                                    <button type='button' onClick={() => loadBot(bot)}><span><Localize i18n_default_text='Load bot' /></span><span aria-hidden='true'>↓</span></button>
                                </article>
                            ))}
                            {filtered_items.length === 0 && <p className='free-bots-page__empty'><Localize i18n_default_text='No bots match your search.' /></p>}
                        </div>
                    </section>
                    <aside className='free-bots-page__aside'>
                        <div className='free-bots-page__aside-tabs'><span className='is-active'><Localize i18n_default_text='About' /></span><span><Localize i18n_default_text='How it works' /></span></div>
                        <div className='free-bots-page__aside-body'>
                            <div className='free-bots-page__aside-icon'>⌘</div>
                            <h2><Localize i18n_default_text='Start with a template' /></h2>
                            <p><Localize i18n_default_text='Load any bot to open it in Bot Builder. Review the settings, choose a demo or real account, and press Run when you are ready.' /></p>
                            <div className='free-bots-page__note'><strong><Localize i18n_default_text='Trading involves risk' /></strong><span><Localize i18n_default_text='Bots do not guarantee profit. Try a demo account first and only trade what you can afford to lose.' /></span></div>
                        </div>
                        <div className='free-bots-page__aside-footer'><span><Localize i18n_default_text='Free starter strategies' /></span><strong>{free_bots.length} <Localize i18n_default_text='bots' /></strong></div>
                    </aside>
                </div>
            </main>
        </div>
    );
};

export default FreeBots;
