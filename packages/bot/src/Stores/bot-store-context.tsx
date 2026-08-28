import React from 'react';

import { bot_store, BotStore } from './bot-store';

const BotStoreContext = React.createContext<BotStore>(bot_store);

export const BotStoreProvider = ({ children }: { children: React.ReactNode }) => {
    return <BotStoreContext.Provider value={bot_store}>{children}</BotStoreContext.Provider>;
};

export const useBotStore = () => React.useContext(BotStoreContext);
