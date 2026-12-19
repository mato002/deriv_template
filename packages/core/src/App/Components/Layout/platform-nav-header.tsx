import React from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import { Button } from '@deriv/components';
import {
    StandaloneChartAreaRegularIcon,
    StandaloneFileChartColumnRegularIcon,
    StandaloneFileLinesRegularIcon,
    StandaloneFolderOpenRegularIcon,
    StandaloneHouseBlankRegularIcon,
    StandalonePuzzleRegularIcon,
    StandaloneShieldCheckRegularIcon,
} from '@deriv/quill-icons';
import { getBrandAssetUrl, getBrandName, getPlatformLogo, routes } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize } from '@deriv-com/translations';

import { AccountActions } from './Header/account-actions';
import { useCurrencyDisplay } from './Header/currency-display';

import './platform-nav-header.scss';

// Add the community invite URLs here when they are ready.
const COMMUNITY_LINKS = {
    whatsapp: '',
    telegram: '',
};

const isManualTradePath = (pathname: string) =>
    pathname === routes.index || pathname.startsWith('/contract') || pathname.startsWith('/positions');

const PlatformNavHeader = observer(() => {
    const history = useHistory();
    const { pathname } = useLocation();
    const { client } = useStore();
    const { is_logged_in } = client;
    const { currency, setCurrency, usd_kes_rate } = useCurrencyDisplay();
    const [is_community_modal_open, setCommunityModalOpen] = React.useState(false);

    React.useEffect(() => {
        if (!is_community_modal_open) return undefined;
        const close_on_escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setCommunityModalOpen(false);
        };
        window.addEventListener('keydown', close_on_escape);
        return () => window.removeEventListener('keydown', close_on_escape);
    }, [is_community_modal_open]);

    const nav_item = (is_active: boolean, requires_account = false) =>
        `platform-nav-header__nav-item${is_active ? ' platform-nav-header__nav-item--active' : ''}${requires_account && !is_logged_in ? ' platform-nav-header__nav-item--locked' : ''}`;

    const nav_icon = (icon: React.ReactNode) => (
        <span className='platform-nav-header__nav-icon' aria-hidden='true'>
            {icon}
        </span>
    );

    const lock_badge = (requires_account: boolean) =>
        requires_account && !is_logged_in ? (
            <span className='platform-nav-header__lock' aria-hidden='true'>
                🔒
            </span>
        ) : null;

    return (
        <header className='platform-nav-header'>
            <div className='platform-nav-header__top-row'>
                <div className='platform-nav-header__brand' onClick={() => history.push(routes.dashboard)}>
                    <img src={getBrandAssetUrl(getPlatformLogo())} alt={getBrandName()} width={28} height={28} />
                </div>
                <button
                    type='button'
                    className='platform-nav-header__community-trigger'
                    aria-label='Join our community'
                    title='Join our community'
                    onClick={() => setCommunityModalOpen(true)}
                >
                    <StandaloneChartAreaRegularIcon iconSize='sm' fill='currentColor' />
                </button>
                <div
                    className='platform-nav-header__currency'
                    aria-label='Balance display currency'
                    title='Display conversion only. Trades remain in your account currency.'
                >
                    <button
                        type='button'
                        className={currency === 'KES' ? 'is-active' : ''}
                        onClick={() => setCurrency('KES')}
                        disabled={!usd_kes_rate}
                        aria-pressed={currency === 'KES'}
                    >
                        KES
                    </button>
                    <button
                        type='button'
                        className={currency === 'USD' ? 'is-active' : ''}
                        onClick={() => setCurrency('USD')}
                        aria-pressed={currency === 'USD'}
                    >
                        USD
                    </button>
                </div>
                <div className='platform-nav-header__account'>
                    <AccountActions />
                </div>
            </div>
            <nav className='platform-nav-header__nav' aria-label='Main navigation'>
                <Button
                    className={nav_item(pathname.startsWith(routes.matches), true)}
                    type='button'
                    onClick={() => history.push(routes.matches)}
                >
                    {nav_icon(<StandaloneShieldCheckRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='MR Matches' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.dashboard))}
                    type='button'
                    onClick={() => history.push(routes.dashboard)}
                >
                    {nav_icon(<StandaloneHouseBlankRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Dashboard' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.bot))}
                    type='button'
                    onClick={() => history.push(routes.bot)}
                >
                    {nav_icon(<StandalonePuzzleRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Bot Builder' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.free_bots), true)}
                    type='button'
                    onClick={() => history.push(routes.free_bots)}
                >
                    {nav_icon(<StandaloneFolderOpenRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Free Bots' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.analyser), true)}
                    type='button'
                    onClick={() => history.push(routes.analyser)}
                >
                    {nav_icon(<StandaloneFileChartColumnRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Analysis Tool' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.copy_trading), true)}
                    type='button'
                    onClick={() => history.push(routes.copy_trading)}
                >
                    {nav_icon(<StandaloneFolderOpenRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Copy Trading' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.charts))}
                    type='button'
                    onClick={() => history.push(routes.charts)}
                >
                    {nav_icon(<StandaloneChartAreaRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Charts' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.risk_calculator), true)}
                    type='button'
                    onClick={() => history.push(routes.risk_calculator)}
                >
                    {nav_icon(<StandaloneFileChartColumnRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Risk Management' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.scanner), true)}
                    type='button'
                    onClick={() => history.push(routes.scanner)}
                >
                    {nav_icon(<StandaloneFileChartColumnRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Signal Scanner' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.auto_strategy))}
                    type='button'
                    onClick={() => history.push(routes.auto_strategy)}
                >
                    {nav_icon(<StandaloneFileChartColumnRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Auto Strategy' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.manual_digit_trader))}
                    type='button'
                    onClick={() => history.push(routes.manual_digit_trader)}
                >
                    {nav_icon(<StandaloneFileChartColumnRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Manual Digit Trader' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.bulk_trader), true)}
                    type='button'
                    onClick={() => history.push(routes.bulk_trader)}
                >
                    {nav_icon(<StandaloneShieldCheckRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Bulk Trader' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.speedbot), true)}
                    type='button'
                    onClick={() => history.push(routes.speedbot)}
                >
                    {nav_icon(<span>⚡</span>)}
                    <Localize i18n_default_text='Speedbot' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.quickbot), true)}
                    type='button'
                    onClick={() => history.push(routes.quickbot)}
                >
                    {nav_icon(<span>🚀</span>)}
                    <Localize i18n_default_text='QuickBot' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.double_double), true)}
                    type='button'
                    onClick={() => history.push(routes.double_double)}
                >
                    {nav_icon(<span>▥</span>)}
                    <Localize i18n_default_text='Double Double' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.hedging_tool), true)}
                    type='button'
                    onClick={() => history.push(routes.hedging_tool)}
                >
                    {nav_icon(<StandaloneShieldCheckRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Hedging Tool' />
                    {lock_badge(true)}
                </Button>
                <Button
                    className={nav_item(isManualTradePath(pathname))}
                    type='button'
                    onClick={() => history.push(routes.index)}
                >
                    {nav_icon(<StandaloneChartAreaRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='DTrader' />
                </Button>
                <Button
                    className={nav_item(pathname.startsWith(routes.reports), true)}
                    type='button'
                    onClick={() => history.push(routes.reports)}
                >
                    {nav_icon(<StandaloneFileLinesRegularIcon iconSize='sm' fill='currentColor' />)}
                    <Localize i18n_default_text='Reports' />
                    {lock_badge(true)}
                </Button>
            </nav>
            {is_community_modal_open && (
                <div
                    className='community-modal'
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) setCommunityModalOpen(false);
                    }}
                >
                    <section
                        className='community-modal__dialog'
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='community-modal-title'
                    >
                        <button
                            type='button'
                            className='community-modal__close'
                            aria-label='Close'
                            onClick={() => setCommunityModalOpen(false)}
                        >
                            ×
                        </button>
                        <h2 id='community-modal-title'>FOLLOW US</h2>
                        <p>Stay connected with our community</p>
                        <div className='community-modal__links'>
                            {(
                                [
                                    ['whatsapp', 'WhatsApp', '◉'],
                                    ['telegram', 'Telegram', '➤'],
                                ] as const
                            ).map(([key, label, icon]) => (
                                <a
                                    key={key}
                                    className={`community-modal__link community-modal__link--${key}`}
                                    href={COMMUNITY_LINKS[key] || undefined}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    aria-disabled={!COMMUNITY_LINKS[key]}
                                    onClick={event => {
                                        if (!COMMUNITY_LINKS[key]) event.preventDefault();
                                    }}
                                >
                                    <span aria-hidden='true'>{icon}</span>
                                    <strong>{label}</strong>
                                </a>
                            ))}
                        </div>
                    </section>
                </div>
            )}
        </header>
    );
});

export default PlatformNavHeader;
