import React from 'react';

import { LabelPairedChevronRightSmRegularIcon } from '@deriv/quill-icons';
import { Text } from '@deriv-com/quill-ui';
import { Localize } from '@deriv-com/translations';

import GridIcon from 'Assets/SvgComponents/ic-grid.svg';
import IconTradeCategory from 'Assets/Trading/Categories/icon-trade-categories';
import { isSameTradeTypeCategory, TAvailableContract } from 'AppV2/Utils/trade-types-utils';

import FireIcon from '../FireIcon';

type TTradeTypesSelectorDrawerProps = {
    available_contracts: TAvailableContract[];
    selected_trade_type: string;
    onTradeTypeSelect: (type: string) => void;
    onGuideClick: () => void;
};

type TCategory = 'all' | 'multipliers' | 'options' | 'accumulators';

const categories: { id: TCategory; label: React.ReactNode }[] = [
    { id: 'all', label: <Localize i18n_default_text='All' /> },
    { id: 'multipliers', label: <Localize i18n_default_text='Multipliers' /> },
    { id: 'options', label: <Localize i18n_default_text='Options' /> },
    { id: 'accumulators', label: <Localize i18n_default_text='Accumulators' /> },
];

const getDrawerCategory = (contract: TAvailableContract) => {
    if (contract.tradeType === 'Accumulators') return 'accumulators';
    if (contract.tradeType === 'Multipliers') return 'multipliers';
    return 'options';
};

const getGroupName = (contract: TAvailableContract) => {
    if (contract.tradeType === 'Accumulators') return 'Accumulators';
    if (contract.tradeType === 'Multipliers') return 'Multipliers';
    if (contract.category === 'digit_based') return 'Digits';
    if (contract.category === 'directional') return 'Ups & Downs';
    return 'Options';
};

const group_order = ['Accumulators', 'Multipliers', 'Options', 'Digits', 'Ups & Downs'];

const TradeTypesSelectorDrawer = ({
    available_contracts,
    selected_trade_type,
    onTradeTypeSelect,
    onGuideClick,
}: TTradeTypesSelectorDrawerProps) => {
    const [active_category, setActiveCategory] = React.useState<TCategory>('all');
    const [search, setSearch] = React.useState('');

    const filtered_contracts = React.useMemo(() => {
        const query = search.trim().toLowerCase();
        return available_contracts.filter(contract => {
            const category_matches =
                active_category === 'all' || getDrawerCategory(contract) === active_category;
            const search_matches = !query || contract.tradeType.toLowerCase().includes(query);
            return category_matches && search_matches;
        });
    }, [active_category, available_contracts, search]);

    const grouped_contracts = React.useMemo(
        () =>
            group_order
                .map(group => ({
                    name: group,
                    contracts: filtered_contracts.filter(contract => getGroupName(contract) === group),
                }))
                .filter(group => group.contracts.length > 0),
        [filtered_contracts]
    );

    return (
        <div
            className='trade-types-drawer'
            role='dialog'
            aria-label='Trade types selection'
            onWheel={event => event.stopPropagation()}
        >
            <nav className='trade-types-drawer__categories' aria-label='Trade type categories'>
                <h2><Localize i18n_default_text='Trade types' /></h2>
                {categories.map(category => (
                    <button
                        key={category.id}
                        type='button'
                        className={active_category === category.id ? 'is-active' : ''}
                        aria-pressed={active_category === category.id}
                        onClick={() => setActiveCategory(category.id)}
                    >
                        <span
                            className={`trade-types-drawer__category-icon trade-types-drawer__category-icon--${category.id}`}
                            aria-hidden='true'
                        >
                            {category.id === 'all' ? (
                                <GridIcon />
                            ) : category.id === 'multipliers' ? (
                                '×'
                            ) : category.id === 'options' ? (
                                '↕'
                            ) : (
                                '⌁'
                            )}
                        </span>
                        <Text size='md'>{category.label}</Text>
                    </button>
                ))}
            </nav>
            <section className='trade-types-drawer__main'>
                <div className='trade-types-drawer__toolbar'>
                    <label className='trade-types-drawer__search'>
                        <span aria-hidden='true' />
                        <input
                            type='search'
                            value={search}
                            onChange={event => setSearch(event.currentTarget.value)}
                            placeholder='Search'
                            aria-label='Search trade types'
                        />
                    </label>
                    <button type='button' className='trade-types-drawer__learn' onClick={onGuideClick}>
                        <Text size='md'><Localize i18n_default_text='Learn more about trade types' /></Text>
                        <LabelPairedChevronRightSmRegularIcon />
                    </button>
                </div>
                <div className='trade-types-drawer__results'>
                    {grouped_contracts.map(group => (
                        <section className='trade-types-drawer__group' key={group.name}>
                            <h3>{group.name}</h3>
                            {group.contracts.map(contract => {
                                const is_selected = contract.for.some(type =>
                                    isSameTradeTypeCategory(type, selected_trade_type)
                                );

                                return (
                                    <button
                                        type='button'
                                        key={contract.id}
                                        className={`trade-types-drawer__item ${is_selected ? 'is-selected' : ''}`}
                                        aria-pressed={is_selected}
                                        onClick={() => onTradeTypeSelect(contract.for[0])}
                                    >
                                        <IconTradeCategory category={contract.for[0]} />
                                        <Text size='md'>
                                            {contract.tradeType}
                                            {contract.show_fire_icon && <FireIcon />}
                                        </Text>
                                    </button>
                                );
                            })}
                        </section>
                    ))}
                    {grouped_contracts.length === 0 && (
                        <p className='trade-types-drawer__empty'><Localize i18n_default_text='No trade types found' /></p>
                    )}
                </div>
            </section>
        </div>
    );
};

export default TradeTypesSelectorDrawer;
