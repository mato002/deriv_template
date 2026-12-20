import React from 'react';

type TDeploymentSettings = {
    app_id?: string;
};

declare global {
    interface Window {
        traderDeploymentSettings?: TDeploymentSettings;
    }
}

/** Load the bundled Deriv Bot app, which owns its Blockly runtime and trade engine. */
const Bot = () => {
    const [is_ready, setIsReady] = React.useState(false);

    React.useLayoutEffect(() => {
        const app_id = window.traderDeploymentSettings?.app_id?.trim();
        if (app_id) {
            // The official Bot app reads this setting when it creates its Deriv API connection.
            window.localStorage.setItem('config.app_id', app_id);
        }
        setIsReady(true);
    }, []);

    return (
        <iframe
            title='Deriv Bot Builder'
            src={is_ready ? '/bot/official/' : 'about:blank'}
            allow='clipboard-read; clipboard-write; fullscreen'
            style={{ display: 'block', width: '100%', height: '100vh', border: 0 }}
        />
    );
};

export default Bot;
