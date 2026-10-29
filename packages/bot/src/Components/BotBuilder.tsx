import React from 'react';
import * as Blockly from 'blockly';
import { observer } from 'mobx-react-lite';

import { useWS } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { useDevice } from '@deriv-com/ui';

import BotHeader from './BotHeader';
import BotToolbar from './BotToolbar';
import BotWorkspace from './BotWorkspace';
import ControlBar from './ControlBar';
import RunSettingsFooter from './RunSettingsFooter';
import QuickStrategyModal from './QuickStrategyModal';
import RunPanel from './RunPanel/RunPanel';
import { useBotStore } from '../Stores/bot-store-context';

const BotBuilder = observer(() => {
    const bot = useBotStore();
    const { client } = useStore();
    const WS = useWS();
    const { isMobile } = useDevice();
    const [workspace, setWorkspace] = React.useState<Blockly.WorkspaceSvg | null>(null);
    const [is_quick_strategy_open, setIsQuickStrategyOpen] = React.useState(false);

    React.useEffect(() => {
        bot.attachSocket(WS, client.currency || 'USD', client.loginid || 'guest');
    }, [WS, client.currency, client.loginid, bot]);

    React.useEffect(() => {
        if (isMobile && bot.is_drawer_open) bot.toggleDrawer();
        else if (!isMobile && !bot.is_drawer_open) bot.toggleDrawer();
    }, [isMobile, bot]);

    return (
        <div className='bot-builder' data-testid='dt_bot_builder'>
            {!isMobile && <BotHeader />}
            <div className='bot-builder__body'>
                <div className='bot-builder__workspace-wrap'>
                    <BotToolbar workspace={workspace} isMobile={isMobile} onQuickStrategy={() => setIsQuickStrategyOpen(true)} />
                    <BotWorkspace isMobile={isMobile} onReady={(ready_workspace, open_quick_strategy) => {
                        setWorkspace(ready_workspace);
                        if (open_quick_strategy) setIsQuickStrategyOpen(true);
                    }} />
                    <RunSettingsFooter />
                </div>
                {isMobile ? <RunPanel mobile /> : <RunPanel />}
            </div>
            <ControlBar />
            {is_quick_strategy_open && workspace && <QuickStrategyModal workspace={workspace} onClose={() => setIsQuickStrategyOpen(false)} />}
        </div>
    );
});

export default BotBuilder;
