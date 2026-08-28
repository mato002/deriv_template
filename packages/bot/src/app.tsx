import React from 'react';

import BotBuilder from './Components/BotBuilder';
import { BotStoreProvider } from './Stores/bot-store-context';

import './sass/app.scss';

const App = () => {
    return (
        <BotStoreProvider>
            <BotBuilder />
        </BotStoreProvider>
    );
};

export default App;
