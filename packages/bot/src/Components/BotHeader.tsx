import React from 'react';
import { useHistory } from 'react-router-dom';

import { Button, Text } from '@deriv/components';
import { formatMoney, getBrandLogo, getBrandLogoDark, getBrandName, redirectToLogin, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, localize } from '@deriv-com/translations';

const BotHeader = observer(() => {
    const history = useHistory();
    const { client, ui, common } = useStore();
    const { is_logged_in, balance, currency } = client;
    const { is_dark_mode_on } = ui;

    return (
        <header className='bot-header'>
            <div className='bot-header__brand' onClick={() => history.push(routes.dashboard)}>
                <img
                    src={`/${is_dark_mode_on ? getBrandLogoDark() : getBrandLogo()}`}
                    alt={getBrandName()}
                    width={28}
                    height={28}
                />
                <Text size='xs' weight='bold'>
                    {getBrandName()}
                </Text>
            </div>
            <nav className='bot-header__nav'>
                <Button className='bot-header__nav-item' type='button' onClick={() => history.push(routes.dashboard)}>
                    <Localize i18n_default_text='Dashboard' />
                </Button>
                <Button className='bot-header__nav-item bot-header__nav-item--active' type='button'>
                    <Localize i18n_default_text='Bot Builder' />
                </Button>
                <Button className='bot-header__nav-item' type='button' onClick={() => history.push(routes.analyser)}>
                    <Localize i18n_default_text='Analyser' />
                </Button>
                <Button className='bot-header__nav-item' type='button' onClick={() => history.push(routes.index)}>
                    <Localize i18n_default_text='Manual trade' />
                </Button>
                {is_logged_in && (
                    <Button className='bot-header__nav-item' type='button' onClick={() => history.push(routes.reports)}>
                        <Localize i18n_default_text='Reports' />
                    </Button>
                )}
            </nav>
            <div className='bot-header__account'>
                {is_logged_in ? (
                    <Text size='xs' weight='bold' className='bot-header__balance'>
                        {formatMoney(currency, balance, true)} {currency}
                    </Text>
                ) : (
                    <Button primary small onClick={() => redirectToLogin(common.current_language)}>
                        {localize('Log in')}
                    </Button>
                )}
            </div>
        </header>
    );
});

export default BotHeader;
