import React from 'react';
import { useHistory } from 'react-router-dom';

import { Text } from '@deriv/components';
import {
    StandaloneFolderOpenRegularIcon,
    StandalonePlayRegularIcon,
    StandalonePuzzleRegularIcon,
} from '@deriv/quill-icons';
import { queueQuickStrategyModal, routes } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from './load-strategy-modal';

const Dashboard = observer(() => {
    const history = useHistory();
    const [is_load_open, setIsLoadOpen] = React.useState(false);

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
                    <Text as='h1' size='xl' weight='bold' className='platform-dashboard__title' id='dashboard-welcome-title'>
                        <Localize i18n_default_text='Your trading hub' />
                    </Text>
                    <Text size='s' className='platform-dashboard__subtitle'>
                        <Localize i18n_default_text='Build your next strategy, explore tools, or trade from one place.' />
                    </Text>
                    <p className='platform-dashboard__quote'>
                        <Localize i18n_default_text='“The market rewards patience and preparation.”' />
                    </p>
                </section>
                <section className='platform-dashboard__actions' aria-labelledby='dashboard-actions-title'>
                    <Text as='h2' size='xs' weight='bold' className='platform-dashboard__section-title' id='dashboard-actions-title'>
                        <Localize i18n_default_text='Quick actions' />
                    </Text>
                    <div className='platform-dashboard__cards'>
                    {cards.map(card => (
                        <button key={card.id} type='button' className='platform-dashboard__card' onClick={card.onClick}>
                            <span className='platform-dashboard__card-icon'>{card.icon}</span>
                            <Text size='s' weight='bold'>
                                {card.title}
                            </Text>
                            <Text size='xs' className='platform-dashboard__card-copy'>
                                {card.description}
                            </Text>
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
