import React from 'react';

import { getAppId } from '@deriv/shared';

/** Render Deriv's official Blockly app and share this site's trading app ID. */
const Bot = () => {
    // Set this before the iframe loads so the official builder uses Matech's
    // registered trading app ID instead of Deriv's default app ID.
    if (typeof window !== 'undefined') {
        window.localStorage.setItem('config.app_id', String(getAppId()));
    }

    return (
        <iframe
            title='Deriv Bot Builder'
            src='/bot/official/'
            allow='clipboard-read; clipboard-write; fullscreen'
            style={{ display: 'block', width: '100%', height: 'calc(100vh - 110px)', border: 0 }}
        />
    );
};

export default Bot;
