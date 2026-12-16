import React from 'react';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import { Text } from '@deriv/components';
import { isFeatureEnabled, redirectToLogin } from '@deriv/shared';
import { useStore } from '@deriv/stores';
import { localize } from '@deriv-com/translations';

import { TRunSpeed } from '../Types';
import { useBotStore } from '../Stores/bot-store-context';

const ControlBar = observer(() => {
    const bot = useBotStore();
    const { client, ui, common } = useStore();
    const { is_logged_in } = client;
    const { is_dark_mode_on, setDarkMode } = ui;
    const [clock, setClock] = React.useState(() => new Date().toISOString().replace('T', ' ').slice(0, 19));

    const handleRun = () => {
        if (bot.is_running) {
            bot.stop();
            return;
        }
        if (!is_logged_in) {
            redirectToLogin(common.current_language);
            return;
        }
        if (bot.run_mode !== 'live' || window.confirm('Start LIVE trading? This can place real trades and lose money.')) {
            bot.start();
        }
    };

    React.useEffect(() => {
        const id = window.setInterval(() => {
            setClock(new Date().toISOString().replace('T', ' ').slice(0, 19));
        }, 1000);
        return () => window.clearInterval(id);
    }, []);

    const speeds: { id: TRunSpeed; label: string }[] = [
        { id: 'slow', label: localize('Slow') },
        { id: 'normal', label: localize('Normal') },
        { id: 'fast', label: localize('Fast') },
    ];

    return (
        <footer className='bot-control-bar'>
            {!is_logged_in && (
                <Text size='xxs' className='bot-control-bar__login-hint'>
                    {localize('Log in to run the bot')}
                </Text>
            )}
            <div className='bot-control-bar__center'>
                <button
                    type='button'
                    className={`bot-control-bar__run${bot.is_running ? ' is-running' : ''}`}
                    onClick={handleRun}
                    aria-label={bot.is_running ? localize('Stop bot') : localize('Run bot')}
                >
                    <span aria-hidden='true'>{bot.is_running ? '■' : '▶'}</span>
                    {bot.is_running ? localize('Stop') : localize('Run')}
                </button>
                <label className='bot-control-bar__execution'>
                    <span>{localize('Execution')}</span>
                    <select
                        aria-label={localize('Execution speed')}
                        value={bot.speed}
                        onChange={event => bot.setSpeed(event.target.value as TRunSpeed)}
                    >
                        {speeds.map(speed => (
                            <option key={speed.id} value={speed.id}>{speed.label.toUpperCase()}</option>
                        ))}
                    </select>
                </label>
            </div>
            <div className='bot-control-bar__status'>
                <span
                    className={classNames('bot-control-bar__dot', {
                        'bot-control-bar__dot--live': bot.is_running,
                    })}
                />
                <Text size='xxxs'>{clock} GMT</Text>
                {isFeatureEnabled('dark_mode') && (
                    <button
                        type='button'
                        className='bot-control-bar__icon-btn'
                        onClick={() => setDarkMode(!is_dark_mode_on)}
                        aria-label={localize('Theme')}
                    >
                        {is_dark_mode_on ? '☾' : '☀'}
                    </button>
                )}
                <Text size='xxxs'>{common.current_language || 'EN'}</Text>
            </div>
        </footer>
    );
});

export default ControlBar;
