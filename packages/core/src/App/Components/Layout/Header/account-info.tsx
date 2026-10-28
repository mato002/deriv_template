import React from 'react';
import classNames from 'classnames';

import { TDerivativesAccount } from '@deriv/api';
import { Text } from '@deriv/components';
import { LegacyChevronDown1pxIcon } from '@deriv/quill-icons';
import { addComma, formatMoney, getAccountType, getCurrencyDisplayCode, useWS } from '@deriv/shared';
import { observer, useStore } from '@deriv/stores';
import { Localize, useTranslations } from '@deriv-com/translations';
import { useDevice } from '@deriv-com/ui';
import { RefetchOptions, RefetchQueryFilters } from '@tanstack/react-query';

import { resetDemoBalance } from '../../../../Services/accounts-api';

import AccountInfoWrapper from './account-info-wrapper';
import AccountSwitcher from './account-switcher';
import { formatDisplayBalance, useCurrencyDisplay } from './currency-display';

interface AccountInfoProps {
    accounts?: TDerivativesAccount[];
    isLoading?: boolean;
    error?: Error | null;
    refetch?: <TPageData>(options?: (RefetchOptions & RefetchQueryFilters<TPageData>) | undefined) => Promise<unknown>;
    onAccountSwitch?: () => void;
}

const AccountInfo = observer(
    ({ accounts = [], isLoading = false, error = null, refetch, onAccountSwitch }: AccountInfoProps) => {
        const { localize } = useTranslations();
        const { isMobile } = useDevice();

        // Get client data from store
        const { client } = useStore();
        const { loginid, balance, currency } = client;
        const WS = useWS();
        const { currency: display_currency, usd_kes_rate } = useCurrencyDisplay();
        const [is_resetting_demo_balance, setIsResettingDemoBalance] = React.useState(false);
        const [reset_demo_balance_message, setResetDemoBalanceMessage] = React.useState('');

        // Dropdown open/close state
        const [is_dropdown_open, setIsDropdownOpen] = React.useState(false);
        const dropdown_ref = React.useRef<HTMLDivElement>(null);

        const accountType = getAccountType();
        const accountTypeHeader = accountType === 'real' ? localize('Real account') : localize('Demo account');
        const isDemoAccount = accountType === 'demo';

        const actual_currency = client.current_account?.currency || currency;
        const can_convert_currency = ['USD', 'KES'].includes(actual_currency) && !!usd_kes_rate;
        let formattedBalance: string | undefined;
        if (balance != null) {
            if (display_currency === actual_currency || !can_convert_currency) {
                formattedBalance = `${addComma(formatMoney(actual_currency, balance, true), 2)} ${getCurrencyDisplayCode(actual_currency)}`;
            } else {
                const converted_balance = actual_currency === 'USD' ? balance * Number(usd_kes_rate) : balance / Number(usd_kes_rate);
                formattedBalance = formatDisplayBalance(converted_balance, display_currency);
            }
        }

        const reset_demo_balance = async () => {
            const active_demo_account = accounts.find(account => account.account_id === loginid && account.account_type === 'demo');
            if (!active_demo_account || is_resetting_demo_balance) return;
            setIsResettingDemoBalance(true);
            setResetDemoBalanceMessage('');
            try {
                await resetDemoBalance(active_demo_account.account_id);
                setResetDemoBalanceMessage(localize('Demo balance reset successfully.'));
                await refetch?.();
                try {
                    await WS?.send?.({ balance: 1 });
                } catch {
                    // The account list refresh still reflects the reset if the balance socket is reconnecting.
                }
            } catch (reset_error) {
                setResetDemoBalanceMessage(reset_error instanceof Error ? reset_error.message : localize('Could not reset demo balance.'));
            } finally {
                setIsResettingDemoBalance(false);
            }
        };

        // Close dropdown when clicking outside
        React.useEffect(() => {
            if (!is_dropdown_open || isMobile) return;

            const handleClickOutside = (event: MouseEvent) => {
                if (dropdown_ref.current && !dropdown_ref.current.contains(event.target as Node)) {
                    setIsDropdownOpen(false);
                }
            };

            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }, [is_dropdown_open, isMobile]);

        const toggleDropdown = () => {
            setIsDropdownOpen(!is_dropdown_open);
        };

        return (
            <React.Fragment>
                <div className='acc-info__wrapper' ref={dropdown_ref}>
                    <AccountInfoWrapper is_mobile={isMobile}>
                        <div className='acc-info__container'>
                            <div
                                data-testid='dt_acc_info'
                                id='dt_core_account-info_acc-info'
                                className={classNames('acc-info', {
                                    'acc-info--is-demo': isDemoAccount,
                                    'acc-info--show': is_dropdown_open && !isMobile,
                                })}
                                onClick={toggleDropdown}
                            >
                                <div className='acc-info__content'>
                                    <div className='acc-info__account-type-header'>
                                        <Text
                                            as='p'
                                            size='xs'
                                            color={isDemoAccount ? 'tertiary' : 'secondary-alternate'}
                                        >
                                            {accountTypeHeader}
                                        </Text>
                                        <LegacyChevronDown1pxIcon
                                            className={classNames('acc-info__select-arrow', {
                                                'acc-info__select-arrow--invert': is_dropdown_open && !isMobile,
                                            })}
                                            fill='var(--color-text-primary)'
                                            iconSize='xs'
                                        />
                                    </div>
                                    {(typeof formattedBalance !== 'undefined' || !currency) && (
                                        <div className='acc-info__balance-section'>
                                            <Text
                                                data-testid='dt_balance'
                                                className={classNames('acc-info__balance', {
                                                    'acc-info__balance--no-currency': !currency && !isDemoAccount,
                                                })}
                                                title={display_currency !== actual_currency && can_convert_currency ? localize('Approximate display conversion only. Trades use the account currency.') : undefined}
                                                size='s'
                                                color='primary'
                                                weight='bold'
                                            >
                                                {!currency ? (
                                                    <Localize i18n_default_text='No currency assigned' />
                                                ) : (
                                                    formattedBalance
                                                )}
                                            </Text>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </AccountInfoWrapper>
                    <AccountSwitcher
                        accounts={accounts}
                        current_loginid={loginid}
                        is_loading={isLoading}
                        error={error}
                        is_open={is_dropdown_open}
                        onClose={() => setIsDropdownOpen(false)}
                        onRefetch={refetch}
                        onAccountSwitch={onAccountSwitch}
                        onResetDemoBalance={reset_demo_balance}
                        is_resetting_demo_balance={is_resetting_demo_balance}
                        reset_demo_balance_message={reset_demo_balance_message}
                    />
                </div>
            </React.Fragment>
        );
    }
);

AccountInfo.displayName = 'AccountInfo';

export default AccountInfo;
