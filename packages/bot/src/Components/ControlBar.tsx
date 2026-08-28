import React from 'react';
import classNames from 'classnames';
import { observer } from 'mobx-react-lite';

import { Button, Text } from '@deriv/components';
import { isFeatureEnabled } from '@deriv/shared';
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
            <div className='bot-control-bar__run'>
                <Button
                    primary={!bot.is_running}
                    secondary={bot.is_running}
                    onClick={() => (bot.is_running ? bot.stop() : bot.start())}
                    is_disabled={!is_logged_in}
                >
                    {bot.is_running ? localize('Stop') : localize('Run')}
                </Button>
                {!is_logged_in && (
                    <Text size='xxs' className='bot-control-bar__login-hint'>
                        {localize('Log in to run the bot')}
                    </Text>
                )}
            </div>
            <div className='bot-control-bar__speed'>
                {speeds.map(speed => (
                    <button
                        key={speed.id}
                        type='button'
                        className={classNames('bot-control-bar__speed-btn', {
                            'bot-control-bar__speed-btn--active': bot.speed === speed.id,
                        })}
                        onClick={() => bot.setSpeed(speed.id)}
                    >
                        {speed.label}
                    </button>
                ))}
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
