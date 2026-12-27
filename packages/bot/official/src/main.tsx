import ReactDOM from 'react-dom/client';

import { AuthWrapper } from './app/AuthWrapper';
import { AnalyticsInitializer } from './utils/analytics';
import { registerPWA } from './utils/pwa-utils';

import './styles/index.scss';

AnalyticsInitializer();
registerPWA()
    .then(registration => {
        if (registration) {
            // eslint-disable-next-line no-console
            console.log('PWA service worker registered successfully for Chrome');
        } else {
            // eslint-disable-next-line no-console
            console.log('PWA service worker disabled for non-Chrome browser');
        }
    })
    .catch(error => {
        // eslint-disable-next-line no-console
        console.error('PWA service worker registration failed:', error);
    });

ReactDOM.createRoot(document.getElementById('root')!).render(<AuthWrapper />);
