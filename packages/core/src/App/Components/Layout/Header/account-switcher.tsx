import React from 'react';
import classNames from 'classnames';

import type { TDerivativesAccount } from '@deriv/api';
import { useMobileBridge } from '@deriv/api';
import { Skeleton, Text } from '@deriv/components';
import {
    LegacyLogout1pxIcon,
    StandaloneArrowsRotateRegularIcon,
    StandaloneCircleExclamationRegularIcon,
} from '@deriv/quill-icons';
import { addComma, getBrandUrl, getCurrencyDisplayCode } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { ActionSheet, Button } from '@deriv-com/quill-ui';
import { Localize, localize } from '@deriv-com/translations';
import { useDevice } from '@deriv-com/ui';

type TAccountSwitcherProps = {
    accounts: TDerivativesAccount[];
    current_loginid: string | undefined;
    is_loading: boolean;
    error: Error | null;
    is_open?: boolean;
    onClose?: () => void;
    onRefetch?: () => void;
    onAccountSwitch?: () => void;
    onResetDemoBalance?: () => void;
    is_resetting_demo_balance?: boolean;
    reset_demo_balance_message?: string;
};

/**
 * AccountSwitcher Component
 * Handles displaying account list in either ActionSheet (mobile) or dropdown (desktop)
 */
const AccountSwitcher = observer(
    ({
        accounts,
        current_loginid,
        is_loading,
        error,
        is_open = true,
        onClose,
        onRefetch,
        onAccountSwitch,
        onResetDemoBalance,
        is_resetting_demo_balance = false,
        reset_demo_balance_message = '',
    }: TAccountSwitcherProps) => {
        const { isMobile } = useDevice();
        const { client } = useStore();
        const { sendBridgeEvent, isBridgeAvailable } = useMobileBridge();
        const current_account = accounts.find(account => account.account_id === current_loginid);
        const [selected_account_type, setSelectedAccountType] = React.useState<'real' | 'demo'>(
            current_account?.account_type === 'demo' ? 'demo' : 'real'
        );

        React.useEffect(() => {
            if (current_account?.account_type) setSelectedAccountType(current_account.account_type);
        }, [current_account?.account_type, current_loginid]);

        const handleAccountClick = (account: TDerivativesAccount) => {
            // Switch account if different from current
            if (account.account_id !== current_loginid) {
                // Notify parent that account switch is starting (fire-and-forget)
                onAccountSwitch?.();

                // Note: switchAccount is fire-and-forget - it updates localStorage and reconnects WebSocket
                // The parent component's loading state will be reset when new data arrives via useDerivativesAccount
                client.switchAccount(account.account_id, account.account_type);
            }

            // Close dropdown/sheet after switching
            onClose?.();
        };

        const handleRefreshClick = () => {
            onRefetch?.();
        };

        const handleLogout = () => {
            onClose?.();
            sendBridgeEvent('trading:back', () => {
                client.logout();
            });
        };

        // Render account list content
        const renderContent = () => {
            if (is_loading) {
                return (
                    <div className='acc-switcher__wrapper'>
                        <div className='acc-switcher__loader'>
                            <Skeleton className='acc-switcher__loader-skeleton' />
                            <Skeleton className='acc-switcher__loader-skeleton' />
                        </div>
                    </div>
                );
            }

            if (error || !accounts || accounts.length === 0) {
                return (
                    <div className='acc-switcher__wrapper'>
                        <div className='acc-switcher__error-container'>
                            <div className='acc-switcher__error-items'>
                                <div className='acc-switcher__error-message'>
                                    <StandaloneCircleExclamationRegularIcon
                                        iconSize='sm'
                                        fill='var(--color-text-warning)'
                                    />
                                    <Text size='xs' color='secondary'>
                                        <Localize i18n_default_text='Failed to load' />
                                    </Text>
                                </div>
                                <Button
                                    className='acc-switcher__refresh-button'
                                    onClick={handleRefreshClick}
                                    variant='secondary'
                                    color='black-white'
                                    size={isMobile ? 'lg' : 'md'}
                                    fullWidth
                                    label={<Localize i18n_default_text='Refresh' />}
                                >
                                    <StandaloneArrowsRotateRegularIcon iconSize='sm' />
                                </Button>
                            </div>
                        </div>
                    </div>
                );
            }

            return (
                <div className='acc-switcher__wrapper'>
                    <div className='acc-switcher__tabs' role='tablist' aria-label={localize('Account type')}>
                        {(['real', 'demo'] as const).map(account_type => (
                            <button
                                key={account_type}
                                type='button'
                                role='tab'
                                aria-selected={selected_account_type === account_type}
                                className={classNames('acc-switcher__tab', {
                                    'acc-switcher__tab--selected': selected_account_type === account_type,
                                })}
                                onClick={() => setSelectedAccountType(account_type)}
                            >
                                {account_type === 'real' ? localize('Real') : localize('Demo')}
                            </button>
                        ))}
                    </div>
                    <div className='acc-switcher__section-title'>
                        <Text size='s' weight='bold' color='primary'>
                            <Localize i18n_default_text='Deriv account' />
                        </Text>
                    </div>
                    <div className='acc-switcher__accounts'>
                        {[...accounts]
                            .filter(account => account.account_type === selected_account_type)
                            .sort((a, b) => {
                                // Sort real accounts first, then demo accounts
                                if (a.account_type === 'real' && b.account_type === 'demo') return -1;
                                if (a.account_type === 'demo' && b.account_type === 'real') return 1;
                                return 0;
                            })
                            .map(account => {
                                const is_selected = account.account_id === current_loginid;
                                const formatted_balance = addComma(account.balance, 2);
                                const currency_display = getCurrencyDisplayCode(account.currency);
                                return (
                                    <button
                                        key={account.account_id}
                                        className={classNames('acc-switcher__account', {
                                            'acc-switcher__account--selected': is_selected,
                                        })}
                                        onClick={() => handleAccountClick(account)}
                                        disabled={is_selected}
                                        aria-label={`${account.account_type === 'real' ? 'Real' : 'Demo'} account ${
                                            account.account_id
                                        } with balance ${formatted_balance} ${currency_display}`}
                                        aria-current={is_selected ? 'true' : undefined}
                                        data-testid={`dt_account_item_${account.account_id}`}
                                        type='button'
                                    >
                                        <div className='acc-switcher__account-details'>
                                            <Text size='s' color='primary' weight='bold'>
                                                {account.account_type === 'demo' ? localize('Demo') : localize('Real')}
                                            </Text>
                                            <Text size='xs' color='secondary'>
                                                {account.account_id}
                                            </Text>
                                        </div>
                                        <div className='acc-switcher__account-balance'>
                                            <Text size='s' color='primary' weight='bold'>
                                                {formatted_balance} {currency_display}
                                            </Text>
                                        </div>
                                    </button>
                                );
                            })}
                    </div>
                    {selected_account_type === 'demo' && accounts.some(account => account.account_type === 'demo') && (
                        <div className='acc-switcher__demo-reset'>
                            <Button
                                className='acc-switcher__demo-reset-button'
                                variant='primary'
                                color='black-white'
                                size={isMobile ? 'lg' : 'md'}
                                fullWidth
                                disabled={is_resetting_demo_balance}
                                label={
                                    is_resetting_demo_balance ? (
                                        <Localize i18n_default_text='Resetting…' />
                                    ) : (
                                        <Localize i18n_default_text='Reset demo balance' />
                                    )
                                }
                                onClick={onResetDemoBalance}
                            />
                            {reset_demo_balance_message && (
                                <p className='acc-switcher__demo-reset-message' role='status'>
                                    {reset_demo_balance_message}
                                </p>
                            )}
                        </div>
                    )}
                    {selected_account_type === 'real' && (
                        <a className='acc-switcher__hub-link' href={`${getBrandUrl()}/traders-hub`}>
                            <Localize i18n_default_text="Looking for CFD accounts? Go to Trader's Hub" />
                        </a>
                    )}
                    {!isBridgeAvailable && (
                        <button
                            type='button'
                            className='acc-switcher__logout'
                            onClick={handleLogout}
                            data-testid='dt_logout_button'
                        >
                            <LegacyLogout1pxIcon iconSize='xs' fill='var(--color-text-danger)' />
                            <Text size='xs' weight='bold' className='acc-switcher__logout-text'>
                                {localize('Log out')}
                            </Text>
                        </button>
                    )}
                </div>
            );
        };

        // For mobile: wrap in ActionSheet
        if (isMobile && is_open && onClose) {
            return (
                <ActionSheet.Root isOpen={is_open} onClose={onClose} expandable={false}>
                    <ActionSheet.Portal showHandlebar shouldCloseOnDrag>
                        <div className='account-switcher-action-sheet'>{renderContent()}</div>
                    </ActionSheet.Portal>
                </ActionSheet.Root>
            );
        }

        // For desktop: render dropdown directly (only if open)
        if (!isMobile && is_open) {
            return renderContent();
        }

        // If not open, render nothing
        return null;
    }
);

export default AccountSwitcher;
