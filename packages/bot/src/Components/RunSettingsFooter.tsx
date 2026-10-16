import React from 'react';
import { observer } from 'mobx-react-lite';

import { localize } from '@deriv-com/translations';

import { useBotStore } from '../Stores/bot-store-context';

const RunSettingsFooter = observer(() => {
    const bot = useBotStore();
    return (
        <section className='bot-run-settings' aria-label={localize('Run settings')}>
            <div className='bot-run-settings__mode'>
                <span>{localize('Run mode')}</span>
                <div role='group' aria-label={localize('Run mode')}>
                    <button
                        type='button'
                        disabled={bot.is_running}
                        className={bot.run_mode === 'paper' ? 'is-selected' : ''}
                        onClick={() => bot.setRunMode('paper')}
                    >
                        {localize('Paper')}
                    </button>
                    <button
                        type='button'
                        disabled={bot.is_running}
                        className={bot.run_mode === 'live' ? 'is-selected' : ''}
                        onClick={() => bot.setRunMode('live')}
                    >
                        {localize('Live')}
                    </button>
                </div>
            </div>
            <div className='bot-run-settings__limits'>
                {(
                    [
                        ['max_stake', localize('Max stake')],
                        ['max_session_loss', localize('Stop at run loss')],
                        ['max_trades', localize('Max trades')],
                        ['max_consecutive_losses', localize('Max losses in a row')],
                    ] as const
                ).map(([key, label]) => (
                    <label key={key}>
                        <span>{label}</span>
                        <input
                            type='number'
                            min='0'
                            step={key === 'max_trades' || key === 'max_consecutive_losses' ? '1' : '0.01'}
                            value={bot.risk_limits[key]}
                            disabled={bot.is_running}
                            onChange={event => bot.setRiskLimit(key, Number(event.target.value))}
                        />
                    </label>
                ))}
            </div>
            <small>{localize('Set a limit to 0 to disable it. Run limits reset each time you start the bot.')}</small>
        </section>
    );
});

export default RunSettingsFooter;
