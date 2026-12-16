import React from 'react';
import { useHistory } from 'react-router-dom';

import { routes } from '@deriv/shared';
import { bot_store } from '@deriv/bot/src/Stores/bot-store';
import { Localize } from '@deriv-com/translations';

import './mobile-quick-runbar.scss';

const MobileQuickRunBar = () => {
    const history = useHistory();
    const [is_fast, setIsFast] = React.useState(bot_store.speed === 'fast');

    const toggleExecutionSpeed = () => {
        const next_is_fast = !is_fast;
        setIsFast(next_is_fast);
        bot_store.setSpeed(next_is_fast ? 'fast' : 'normal');
    };

    return (
        <div className='mobile-quick-runbar'>
            <button type='button' className='mobile-quick-runbar__run' onClick={() => history.push(routes.bot)}>
                <span aria-hidden='true'>▶</span><Localize i18n_default_text='Run' />
            </button>
            <div className='mobile-quick-runbar__execution'><span><Localize i18n_default_text='Execution' /></span><strong>{is_fast ? 'FAST' : 'NORMAL'}</strong></div>
            <button type='button' className={`mobile-quick-runbar__toggle${is_fast ? ' is-fast' : ''}`} onClick={toggleExecutionSpeed} aria-label='Toggle fast execution' aria-pressed={is_fast}>
                <span />
            </button>
        </div>
    );
};

export default MobileQuickRunBar;
