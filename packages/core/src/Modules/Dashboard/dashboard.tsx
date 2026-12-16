import React from 'react';
import { useHistory } from 'react-router-dom';

import {
    StandaloneFolderOpenRegularIcon,
    StandalonePlayRegularIcon,
    StandalonePuzzleRegularIcon,
} from '@deriv/quill-icons';
import { queueQuickStrategyModal, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from './load-strategy-modal';

const Dashboard = observer(() => {
    const history = useHistory();
    const { client } = useStore();
    const [is_load_open, setIsLoadOpen] = React.useState(false);
    const [clock, setClock] = React.useState(() => new Date());
    const [quote_index, setQuoteIndex] = React.useState(0);

    React.useEffect(() => {
        const clock_timer = window.setInterval(() => setClock(new Date()), 60_000);
        const quote_timer = window.setInterval(() => setQuoteIndex(index => (index + 1) % 6), 12_000);
        return () => {
            window.clearInterval(clock_timer);
            window.clearInterval(quote_timer);
        };
    }, []);

    const hour = clock.getHours();
    const greeting = hour < 12 ? localize('Good morning') : hour < 18 ? localize('Good afternoon') : localize('Good evening');
    const account = client.loginid || localize('Trader');
    const motivational_quotes = [
        localize('The market rewards patience and preparation.'),
        localize('Consistency is built one thoughtful decision at a time.'),
        localize('Protect your capital; opportunity will come again.'),
        localize('A clear plan is stronger than a rushed prediction.'),
        localize('Learn from every trade and keep improving.'),
        localize('Discipline turns a strategy into a habit.'),
    ];

    const goToBot = () => history.push(routes.bot);

    const cards = [
        {
            id: 'load',
            title: localize('Upload Bot'),
            description: localize('Open a saved strategy or import an XML file from your device.'),
            action: localize('Upload bot'),
            icon: <StandaloneFolderOpenRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => setIsLoadOpen(true),
        },
        {
            id: 'builder',
            title: localize('Bot Editor'),
            description: localize('Create and edit automated strategies on the visual workspace.'),
            action: localize('Open builder'),
            icon: <StandalonePuzzleRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: goToBot,
        },
        {
            id: 'free-bots',
            title: localize('Free Bots'),
            description: localize('Browse ready-made digit strategies and load one into Bot Builder.'),
            action: localize('Browse free bots'),
            icon: <StandaloneFolderOpenRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => history.push(routes.free_bots),
        },
        {
            id: 'quick',
            title: localize('Quick strategy'),
            description: localize('Choose a strategy template, then set the market, stake, and duration in Bot Builder.'),
            action: localize('Use quick bot'),
            icon: <StandalonePlayRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => {
                queueQuickStrategyModal();
                goToBot();
            },
        },
    ];

    return (
        <div className='platform-dashboard' data-testid='dt_platform_dashboard'>
            <main className='platform-dashboard__main'>
                <section className='platform-dashboard__welcome' aria-labelledby='dashboard-welcome-title'>
                    <h1 className='platform-dashboard__title' id='dashboard-welcome-title'>
                        <Localize i18n_default_text='{{greeting}}, {{account}}' values={{ greeting, account }} /> <span aria-hidden='true'>👋</span>
                    </h1>
                    <p className='platform-dashboard__subtitle'>
                        <Localize i18n_default_text='Build your next strategy, explore tools, or trade from one place.' />
                    </p>
                    <p className='platform-dashboard__quote'>
                        “{motivational_quotes[quote_index]}”
                    </p>
                </section>
                <section className='platform-dashboard__actions' aria-labelledby='dashboard-actions-title'>
                    <h2 className='platform-dashboard__section-title' id='dashboard-actions-title'>
                        <Localize i18n_default_text='Quick actions' />
                    </h2>
                    <div className='platform-dashboard__cards'>
                    {cards.map(card => (
                        <button key={card.id} type='button' className='platform-dashboard__card' onClick={card.onClick}>
                            <span className='platform-dashboard__card-icon'>{card.icon}</span>
                            <strong className='platform-dashboard__card-title'>
                                {card.title}
                            </strong>
                            <span className='platform-dashboard__card-copy'>
                                {card.description}
                            </span>
                            <span className='platform-dashboard__card-action'>{card.action}</span>
                        </button>
                    ))}
                    </div>
                </section>
            </main>
            <LoadStrategyModal
                is_open={is_load_open}
                onClose={() => setIsLoadOpen(false)}
                onLoaded={() => {
                    setIsLoadOpen(false);
                    goToBot();
                }}
            />
        </div>
    );
});

export default Dashboard;
