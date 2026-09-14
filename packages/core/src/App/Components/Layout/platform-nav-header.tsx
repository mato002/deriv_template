import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { Button, Text } from '@deriv/components';
import { formatMoney, getBrandName, getPlatformLogo, getSignupUrl, redirectToLogin, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

import './platform-nav-header.scss';

const isManualTradePath = (pathname: string) =>
    pathname === routes.index || pathname.startsWith('/contract') || pathname.startsWith('/positions');

const PlatformNavHeader = observer(({ account }: { account?: React.ReactNode }) => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { client, common } = useStore();
    const { is_logged_in, balance, currency } = client;

    const nav_item = (is_active: boolean) =>
        `platform-nav-header__nav-item${is_active ? ' platform-nav-header__nav-item--active' : ''}`;

    return (
        <header className='platform-nav-header'>
            <div className='platform-nav-header__brand' onClick={() => history.push(routes.dashboard)}>
                <img src={`/${getPlatformLogo()}`} alt={getBrandName()} width={28} height={28} />
                <Text size='xs' weight='bold'>
                    {getBrandName()}
                </Text>
            </div>
            <nav className='platform-nav-header__nav'>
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
            <div className='platform-nav-header__account'>
                {account ??
                    (is_logged_in ? (
                        <Text size='xs' weight='bold'>
                            {formatMoney(currency, balance, true)} {currency}
                        </Text>
                    ) : (
                        <div className='platform-nav-header__logged-out'>
                            {getSignupUrl() && (
                                <Button
                                    className='platform-nav-header__signup'
                                    secondary
                                    small
                                    type='button'
                                    onClick={() => window.open(getSignupUrl(), '_blank', 'noopener,noreferrer')}
                                >
                                    <Localize i18n_default_text='Sign up' />
                                </Button>
                            )}
                            <Button
                                className='platform-nav-header__login'
                                primary
                                small
                                type='button'
                                onClick={() => redirectToLogin(common.current_language)}
                            >
                                <Localize i18n_default_text='Log in' />
                            </Button>
                        </div>
                    ))}
            </div>
        </header>
    );
});

export default PlatformNavHeader;
