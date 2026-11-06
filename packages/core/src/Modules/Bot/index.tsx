import React from 'react';

import BotBuilder from '@deriv/bot/src/Components/BotBuilder';
import { BotStoreProvider } from '@deriv/bot/src/Stores/bot-store-context';

/** Render the site's own bot builder inside the shared application shell. */
const Bot = () => (
    <BotStoreProvider>
        <BotBuilder />
    </BotStoreProvider>
);

export default Bot;
