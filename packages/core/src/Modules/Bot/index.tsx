import React from 'react';
import BotBuilder from '@deriv/bot/src/Components/BotBuilder';
import { BotStoreProvider } from '@deriv/bot/src/Stores/bot-store-context';

/** Keep Blockly inside Arrow Trader's shell; only the builder workspace is rendered here. */
const Bot = () => (
    <BotStoreProvider>
        <BotBuilder />
    </BotStoreProvider>
);

export default Bot;
