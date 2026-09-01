import React from 'react';
import { useHistory } from 'react-router-dom';

import { Button, Text } from '@deriv/components';
import {
    StandaloneChartAreaRegularIcon,
    StandaloneFileChartColumnRegularIcon,
    StandaloneFolderOpenRegularIcon,
    StandalonePlayRegularIcon,
    StandalonePuzzleRegularIcon,
} from '@deriv/quill-icons';
import {
    formatMoney,
    getBrandLogo,
    getBrandLogoDark,
    getBrandName,
    queueQuickStrategy,
    redirectToLogin,
    routes,
} from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

import LoadStrategyModal from './load-strategy-modal';

const Dashboard = observer(() => {
    const history = useHistory();
    const { client, ui, common } = useStore();
    const { is_logged_in, balance, currency } = client;
    const { is_dark_mode_on } = ui;
    const [is_load_open, setIsLoadOpen] = React.useState(false);

    const goToBot = () => history.push(routes.bot);
    const goToAnalyser = () => history.push(routes.analyser);
    const goToTrade = () => history.push(routes.index);

    const cards = [
        {
            id: 'load',
            title: localize('Load bot'),
            description: localize('Open a saved strategy or import an XML file from your device.'),
            action: localize('Load strategy'),
            icon: <StandaloneFolderOpenRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => setIsLoadOpen(true),
        },
        {
            id: 'builder',
            title: localize('Bot Builder'),
            description: localize('Create and edit automated strategies on the visual workspace.'),
            action: localize('Open builder'),
            icon: <StandalonePuzzleRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: goToBot,
        },
        {
            id: 'analyser',
            title: localize('Analyser'),
            description: localize('Scan last digits on Volatility markets, then add strategies you get.'),
            action: localize('Open analyser'),
            icon: <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: goToAnalyser,
        },
        {
            id: 'quick',
            title: localize('Quick strategy'),
            description: localize('Start with a ready Volatility 100 (1s) Rise/Fall bot and run it.'),
            action: localize('Use quick bot'),
            icon: <StandalonePlayRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => {
                queueQuickStrategy();
                goToBot();
            },
        },
        {
            id: 'manual',
            title: localize('Manual trading'),
            description: localize('Trade from the chart with full control over each contract.'),
            action: localize('Open trader'),
            icon: <StandaloneChartAreaRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: goToTrade,
        },
    ];

    return (
        <div className='platform-dashboard' data-testid='dt_platform_dashboard'>
            <header className='platform-dashboard__header'>
                <div className='platform-dashboard__brand'>
                    <img
                        src={`/${is_dark_mode_on ? getBrandLogoDark() : getBrandLogo()}`}
                        alt={getBrandName()}
                        width={28}
                        height={28}
                    />
                    <Text size='xs' weight='bold'>
                        {getBrandName()}
                    </Text>
                </div>
                <nav className='platform-dashboard__nav'>
                    <Button className='platform-dashboard__nav-item platform-dashboard__nav-item--active' type='button'>
                        <Localize i18n_default_text='Dashboard' />
                    </Button>
                    <Button className='platform-dashboard__nav-item' type='button' onClick={goToBot}>
                        <Localize i18n_default_text='Bot Builder' />
                    </Button>
                    <Button className='platform-dashboard__nav-item' type='button' onClick={goToAnalyser}>
                        <Localize i18n_default_text='Analyser' />
                    </Button>
                    <Button className='platform-dashboard__nav-item' type='button' onClick={goToTrade}>
                        <Localize i18n_default_text='Manual trade' />
                    </Button>
                    {is_logged_in && (
                        <Button
                            className='platform-dashboard__nav-item'
                            type='button'
                            onClick={() => history.push(routes.reports)}
                        >
                            <Localize i18n_default_text='Reports' />
                        </Button>
                    )}
                </nav>
                <div className='platform-dashboard__account'>
                    {is_logged_in ? (
                        <Text size='xs' weight='bold'>
                            {formatMoney(currency, balance, true)} {currency}
                        </Text>
                    ) : (
                        <Button primary small onClick={() => redirectToLogin(common.current_language)}>
                            {localize('Log in')}
                        </Button>
                    )}
                </div>
            </header>
            <main className='platform-dashboard__main'>
                <Text as='h1' size='l' weight='bold' className='platform-dashboard__title'>
                    <Localize i18n_default_text='Your trading hub' />
                </Text>
                <Text size='s' className='platform-dashboard__subtitle'>
                    <Localize i18n_default_text='Load a bot, build a new one, or trade manually — all on Matech traders.' />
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
