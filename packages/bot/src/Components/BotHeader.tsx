import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { Button, Text } from '@deriv/components';
import {
    formatMoney,
    getBrandLogo,
    getBrandLogoDark,
    getBrandName,
    getSignupUrl,
    redirectToLogin,
    routes,
} from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

const isManualTradePath = (pathname: string) =>
    pathname === routes.index || pathname.startsWith('/contract') || pathname.startsWith('/positions');

const BotHeader = observer(() => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { client, ui, common } = useStore();
    const { is_logged_in, balance, currency } = client;
    const { is_dark_mode_on } = ui;
    const signup_url = getSignupUrl();

    const nav_item = (is_active: boolean) => `bot-header__nav-item${is_active ? ' bot-header__nav-item--active' : ''}`;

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
                <Button
                    className={nav_item(pathname.startsWith(routes.dashboard))}
                    type='button'
                    onClick={() => history.push(routes.dashboard)}
                >
                    <Localize i18n_default_text='Dashboard' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.bot))}
                    type='button'
                    onClick={() => history.push(routes.bot)}
                >
                    <Localize i18n_default_text='Bot Builder' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.analyser))}
                    type='button'
                    onClick={() => history.push(routes.analyser)}
                >
                    <Localize i18n_default_text='Analyser' />
                </Button>
                <Button
                    className={nav_item(isManualTradePath(pathname))}
                    type='button'
                    onClick={() => history.push(routes.index)}
                >
                    <Localize i18n_default_text='Manual trade' />
                </Button>
                {is_logged_in && (
                    <Button
                        className={nav_item(pathname.startsWith(routes.reports))}
                        type='button'
                        onClick={() => history.push(routes.reports)}
                    >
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
                    <div className='bot-header__logged-out'>
                        {signup_url && (
                            <Button
                                className='bot-header__signup'
                                secondary
                                small
                                type='button'
                                onClick={() => window.open(signup_url, '_blank', 'noopener,noreferrer')}
                            >
                                <Localize i18n_default_text='Sign up' />
                            </Button>
                        )}
                        <Button primary small type='button' onClick={() => redirectToLogin(common.current_language)}>
                            <Localize i18n_default_text='Log in' />
                        </Button>
                    </div>
                )}
            </div>
        </header>
    );
});

export default BotHeader;
