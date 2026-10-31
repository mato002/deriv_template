import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { Button, Text } from '@deriv/components';
import { getBrandName, getPlatformLogo, routes } from '@deriv/shared';
import { observer } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

import { AccountActions } from './Header/account-actions';
import { useCurrencyDisplay } from './Header/currency-display';

import './platform-nav-header.scss';

const isManualTradePath = (pathname: string) =>
    pathname === routes.index || pathname.startsWith('/contract') || pathname.startsWith('/positions');

const PlatformNavHeader = observer(() => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { currency, setCurrency, usd_kes_rate } = useCurrencyDisplay();

    const nav_item = (is_active: boolean) =>
        `platform-nav-header__nav-item${is_active ? ' platform-nav-header__nav-item--active' : ''}`;

    return (
        <header className='platform-nav-header'>
            <div className='platform-nav-header__top-row'>
                <div className='platform-nav-header__brand' onClick={() => history.push(routes.dashboard)}>
                    <img src={`/${getPlatformLogo()}`} alt={getBrandName()} width={28} height={28} />
                    <Text size='xs' weight='bold'>
                        {getBrandName()}
                    </Text>
                </div>
                <div className='platform-nav-header__currency' aria-label='Balance display currency' title='Display conversion only. Trades remain in your account currency.'>
                    <button type='button' className={currency === 'KES' ? 'is-active' : ''} onClick={() => setCurrency('KES')} disabled={!usd_kes_rate} aria-pressed={currency === 'KES'}>
                        KSh
                    </button>
                    <button type='button' className={currency === 'USD' ? 'is-active' : ''} onClick={() => setCurrency('USD')} aria-pressed={currency === 'USD'}>
                        USD
                    </button>
                </div>
                <div className='platform-nav-header__account'>
                    <AccountActions />
                </div>
            </div>
            <nav className='platform-nav-header__nav' aria-label='Main navigation'>
                <Button
                    className={nav_item(pathname.startsWith(routes.dashboard))}
                    type='button'
                    onClick={() => history.push(routes.dashboard)}
                >
                    <Localize i18n_default_text='Dashboard' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.free_bots))}
                    type='button'
                    onClick={() => history.push(routes.free_bots)}
                >
                    <Localize i18n_default_text='Free Bots' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.bot))}
                    type='button'
                    onClick={() => history.push(routes.bot)}
                >
                    <Localize i18n_default_text='Deriv Bot' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.analyser))}
                    type='button'
                    onClick={() => history.push(routes.analyser)}
                >
                    <Localize i18n_default_text='Analyser' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.scanner))}
                    type='button'
                    onClick={() => history.push(routes.scanner)}
                >
                    <Localize i18n_default_text='Signal' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.matches))}
                    type='button'
                    onClick={() => history.push(routes.matches)}
                >
                    <Localize i18n_default_text='Matches' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.bulk_trader))}
                    type='button'
                    onClick={() => history.push(routes.bulk_trader)}
                >
                    <Localize i18n_default_text='Bulk Trader' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.risk_calculator))}
                    type='button'
                    onClick={() => history.push(routes.risk_calculator)}
                >
                    <Localize i18n_default_text='Risk Calculator' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.hedging_tool))}
                    type='button'
                    onClick={() => history.push(routes.hedging_tool)}
                >
                    <Localize i18n_default_text='Hedging Tool' />
                </Button>
                <Button
                    className={nav_item(isManualTradePath(pathname))}
                    type='button'
                    onClick={() => history.push(routes.index)}
                >
                    <Localize i18n_default_text='Manual trade' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.reports))}
                    type='button'
                    onClick={() => history.push(routes.reports)}
                >
                    <Localize i18n_default_text='Reports' />
                </Button>
            </nav>
        </header>
    );
});

export default PlatformNavHeader;
