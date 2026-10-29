import React from 'react';
import { useHistory } from 'react-router-dom';

import { Text } from '@deriv/components';
import {
    StandaloneChartAreaRegularIcon,
    StandaloneFileChartColumnRegularIcon,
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
    const goToAnalyser = () => history.push(routes.analyser);
    const goToScanner = () => history.push(routes.scanner);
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
            id: 'free-bots',
            title: localize('Free Bots'),
            description: localize('Browse ready-made digit strategies and load one into Bot Builder.'),
            action: localize('Browse free bots'),
            icon: <StandaloneFolderOpenRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => history.push(routes.free_bots),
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
            id: 'scanner',
            title: localize('Signal Scanner'),
            description: localize('Pick a digit strategy, watch the latest tick, and run Analyse.'),
            action: localize('Open scanner'),
            icon: <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: goToScanner,
        },
        {
            id: 'risk-calculator',
            title: localize('Risk Calculator'),
            description: localize('Plan stake sizes and see how consecutive losses affect your trading capital.'),
            action: localize('Calculate risk'),
            icon: <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => history.push(routes.risk_calculator),
        },
        {
            id: 'hedging-tool',
            title: localize('Hedging Tool'),
            description: localize('Compare and place paired Deriv contracts with live quotes and settlement tracking.'),
            action: localize('Open hedging tool'),
            icon: <StandaloneFileChartColumnRegularIcon iconSize='md' fill='var(--color-interactive-primary)' />,
            onClick: () => history.push(routes.hedging_tool),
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
