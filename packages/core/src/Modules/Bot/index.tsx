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
    const iframe_ref = React.useRef<HTMLIFrameElement>(null);

    React.useLayoutEffect(() => {
        const app_id = window.traderDeploymentSettings?.app_id?.trim();
        if (app_id) {
            // The official Bot app reads this setting when it creates its Deriv API connection.
            window.localStorage.setItem('config.app_id', app_id);
        }
        setIsReady(true);
    }, []);

    React.useEffect(() => {
        const on_bot_command = (event: Event) => {
            const command = (event as CustomEvent<{ command?: string }>).detail?.command;
            if (command !== 'run' && command !== 'stop' && command !== 'reset') return;
            iframe_ref.current?.contentWindow?.postMessage(
                { type: 'deriv-bot-command', command },
                window.location.origin
            );
        };
        window.addEventListener('deriv-bot-command', on_bot_command);
        return () => window.removeEventListener('deriv-bot-command', on_bot_command);
    }, []);

    return (
        <iframe
            ref={iframe_ref}
            id='deriv-official-bot-frame'
            title='Deriv Bot Builder'
            src={is_ready ? '/bot/official/?embed=builder#bot_builder' : 'about:blank'}
            allow='clipboard-read; clipboard-write; fullscreen'
            style={{ display: 'block', width: '100%', height: '100%', minHeight: 0, border: 0 }}
        />
    );
};

export default Bot;
