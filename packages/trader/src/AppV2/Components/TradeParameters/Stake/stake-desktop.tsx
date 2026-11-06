import React, { useCallback } from 'react';
import { observer } from 'mobx-react-lite';

import { getCurrencyDisplayCode } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';

import { TabSelector } from 'AppV2/Components/InputPopover';
import {
    ChipsWithInputToggle,
    TradeParameterPopover,
    useTradeParameterPopover,
} from 'AppV2/Components/TradeParameters/Shared';
import { getStakePresets } from 'AppV2/Config/trade-parameter-presets';
import useTradeError from 'AppV2/Hooks/useTradeError';
import { mapContractTypeToStakePresetKey } from 'AppV2/Utils/trade-params-preset-utils';
import { getDisplayedContractTypes } from 'AppV2/Utils/trade-types-utils';
import { useTraderStore } from 'Stores/useTraderStores';

import { TTradeParametersProps } from '../trade-parameters';

import StakeInputDesktop from './stake-input-desktop';

const StakePopoverContent: React.FC<{
    active_tab: 'chips' | 'input';
    amount: number;
    currency: string;
    is_open: boolean;
    contract_type: string;
    onChipSelect: (amount: number) => void;
}> = ({ active_tab, amount, currency, is_open, contract_type, onChipSelect }) => {
    const { closePopover } = useTradeParameterPopover();

    const handleChipSelectAndClose = useCallback(
        (chip_amount: number) => {
            onChipSelect(chip_amount);
            closePopover();
        },
        [onChipSelect, closePopover]
    );

    // Map contract_type to the preset key and get the appropriate stake presets
    const presetKey = mapContractTypeToStakePresetKey(contract_type);
    const chipValues = presetKey ? getStakePresets(presetKey) : undefined;

    // Fallback to a default set if no presets found (backward compatibility)
    const defaultChipValues = [1, 5, 10, 20, 50, 100];

    return (
        <ChipsWithInputToggle
            activeTab={active_tab}
            chipValues={chipValues || defaultChipValues}
            selectedValue={amount}
            onSelect={handleChipSelectAndClose}
            formatValue={(val: number) => `${val} ${getCurrencyDisplayCode(currency)}`}
            inputComponent={<StakeInputDesktop onClose={closePopover} is_open={is_open} />}
        />
    );
};

const Stake = observer(({ is_minimized }: TTradeParametersProps) => {
    const {
        amount,
        basis,
        currency,
        contract_type,
        has_open_accu_contract,
        is_market_closed,
        is_multiplier,
        trade_types,
        trade_type_tab,
        proposal_info,
        validation_params,
        onChange,
    } = useTraderStore();
    const { is_error_matching_field: has_error } = useTradeError({ error_fields: ['stake', 'amount'] });

    const [is_open, setIsOpen] = React.useState(false);
    const [active_tab, setActiveTab] = React.useState<'chips' | 'input'>('chips');

    const contract_types = getDisplayedContractTypes(trade_types, contract_type, trade_type_tab);
    const is_all_types_with_errors = contract_types.every(item => proposal_info?.[item]?.has_error);
    const stake_validation = contract_types.map(type => validation_params[type]?.stake).find(Boolean);
    const min_stake = Number(stake_validation?.min ?? 0);
    const max_stake = Number(stake_validation?.max ?? Number.MAX_SAFE_INTEGER);

    // Showing snackbar for all cases, except when it is Rise/Fall or Digits and only one subtype has error
    const should_show_snackbar = contract_types.length === 1 || is_multiplier || is_all_types_with_errors;

    const handleTabChange = (tab: 'chips' | 'input') => {
        setActiveTab(tab);
    };

    const onClose = React.useCallback(() => {
        setIsOpen(false);
        setActiveTab('chips');
    }, []);

    const handleChipSelect = React.useCallback(
        (chip_amount: number) => {
            onChange({ target: { name: 'amount', value: chip_amount } });
        },
        [onChange]
    );

    return (
        <div className='trade-params__stake-stepper'>
            <button
                type='button'
                aria-label='Decrease stake'
                disabled={has_open_accu_contract || is_market_closed || Number(amount) <= min_stake}
                onClick={() => onChange({ target: { name: 'amount', value: Math.max(min_stake, Number(amount) - 1) } })}
            >
                −
            </button>
            <TradeParameterPopover
                label={
                    <Localize
                        i18n_default_text={basis === 'payout' ? 'Payout' : 'Stake'}
                        key={`${basis === 'payout' ? 'payout' : 'stake'}${is_minimized ? '-minimized' : ''}`}
                    />
                }
                value={`${amount} ${getCurrencyDisplayCode(currency)}`}
                is_minimized={is_minimized}
                disabled={has_open_accu_contract || is_market_closed}
                has_error={has_error && should_show_snackbar}
                popover_classname='stake-popover'
                header={<TabSelector activeTab={active_tab} onTabChange={handleTabChange} />}
                onOpen={() => setIsOpen(true)}
                onClose={onClose}
            >
                <StakePopoverContent
                    active_tab={active_tab}
                    amount={amount}
                    currency={currency}
                    is_open={is_open}
                    contract_type={contract_type}
                    onChipSelect={handleChipSelect}
                />
            </TradeParameterPopover>
            <button
                type='button'
                aria-label='Increase stake'
                disabled={has_open_accu_contract || is_market_closed || Number(amount) >= max_stake}
                onClick={() => onChange({ target: { name: 'amount', value: Math.min(max_stake, Number(amount) + 1) } })}
            >
                +
            </button>
        </div>
    );
});

export default Stake;
