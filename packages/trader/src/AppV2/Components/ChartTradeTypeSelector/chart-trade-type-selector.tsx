import React from 'react';
import { observer } from 'mobx-react-lite';

import { LabelPairedChevronRightSmRegularIcon, StandaloneChevronLeftRegularIcon } from '@deriv/quill-icons';
import { Localize } from '@deriv-com/translations';
import { Text } from '@deriv-com/quill-ui';

import Guide from 'AppV2/Components/Guide';
import TradeTypesSelector from 'AppV2/Components/TradeTypesSelector';
import useContractsFor from 'AppV2/Hooks/useContractsFor';
import { AVAILABLE_CONTRACTS } from 'AppV2/Utils/trade-types-utils';
import IconTradeCategory from 'Assets/Trading/Categories/icon-trade-categories';
import { useTraderStore } from 'Stores/useTraderStores';

import './chart-trade-type-selector.scss';

const ChartTradeTypeSelector = observer(() => {
    const { contract_type, onChange } = useTraderStore();
    const { trade_types } = useContractsFor();
    const [is_guide_open, setIsGuideOpen] = React.useState(false);
    const [guide_key, setGuideKey] = React.useState(0);

    const available_contracts = React.useMemo(
        () => AVAILABLE_CONTRACTS.filter(contract => trade_types.some(tt => contract.for.includes(tt.value))),
        [trade_types]
    );

    const selected_label = React.useMemo(() => {
        const from_contracts = available_contracts.find(contract => contract.for.includes(contract_type));
        if (from_contracts?.tradeType) return from_contracts.tradeType;
        return trade_types.find(tt => tt.value === contract_type)?.text || contract_type;
    }, [available_contracts, contract_type, trade_types]);

    if (!trade_types.length) return null;

    return (
        <div className='trade-panel-type-selector'>
            <button
                type='button'
                className='trade-panel-type-selector__guide-link'
                onClick={() => {
                    setIsGuideOpen(true);
                    setGuideKey(prev => prev + 1);
                }}
            >
                <Text size='sm'><Localize i18n_default_text='Learn about this trade type' /></Text>
                <LabelPairedChevronRightSmRegularIcon />
            </button>
            <div className='trade-panel-type-selector__card'>
                <TradeTypesSelector
                    variant='dropdown'
                    selected_label={selected_label}
                    trigger_prefix={
                        <>
                            <span className='trade-panel-type-selector__back' aria-hidden='true'>
                                <StandaloneChevronLeftRegularIcon
                                    iconSize='sm'
                                    fill='var(--component-textIcon-normal-default)'
                                />
                            </span>
                            <span className='trade-panel-type-selector__icons' aria-hidden='true'>
                                <IconTradeCategory category={contract_type} />
                            </span>
                        </>
                    }
                    available_contracts={available_contracts}
                    selected_trade_type={contract_type}
                    onTradeTypeSelect={(type: string) => {
                        onChange({
                            target: {
                                name: 'contract_type',
                                value: type,
                            },
                        });
                    }}
                    onGuideClick={() => {
                        setIsGuideOpen(true);
                        setGuideKey(prev => prev + 1);
                    }}
                />
            </div>
            {is_guide_open && (
                <Guide
                    key={guide_key}
                    show_trigger_button={false}
                    is_open_by_default
                    show_description_in_a_modal
                    show_all_trade_types_in_guide
                />
            )}
        </div>
    );
});

export default ChartTradeTypeSelector;
