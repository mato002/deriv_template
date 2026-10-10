import { useState } from 'react';
import { useLocation } from 'react-router-dom';

import { observer } from '@deriv/stores';
import { useAdminStore } from '../Stores/admin-store-context';

import './strategy-builder.scss';

interface Strategy {
    id: string;
    name: string;
    market: string;
    entryRules: {
        consecutiveTicks: number;
        digitCondition: 'over' | 'under' | 'matches' | 'differs';
        digitValue: number;
        digitPercentage: number;
    };
    exitRules: {
        stake: number;
        takeProfit: number;
        stopLoss: number;
        martingaleFactor: number;
    };
    isActive: boolean;
}

interface PartialStrategy {
    id?: string;
    name?: string;
    market?: string;
    entryRules?: Partial<Strategy['entryRules']>;
    exitRules?: Partial<Strategy['exitRules']>;
    isActive?: boolean;
}

const StrategyBuilder = observer(() => {
    const adminStore = useAdminStore();
    const { search } = useLocation();
    const strategyParams = new URLSearchParams(search);
    const requestedCondition = strategyParams.get('condition');
    const initialCondition = ['over', 'under', 'matches', 'differs'].includes(requestedCondition || '')
        ? (requestedCondition as Strategy['entryRules']['digitCondition'])
        : 'over';
    const requestedDigit = Number(strategyParams.get('digit'));
    const initialDigit =
        Number.isInteger(requestedDigit) && requestedDigit >= 0 && requestedDigit <= 9 ? requestedDigit : 3;
    const [currentStrategy, setCurrentStrategy] = useState<PartialStrategy>(() => ({
        name: '',
        market: strategyParams.get('market') || 'R_100',
        entryRules: {
            consecutiveTicks: 2,
            digitCondition: initialCondition,
            digitValue: initialDigit,
            digitPercentage: 50,
        },
        exitRules: {
            stake: 1,
            takeProfit: 10,
            stopLoss: 5,
            martingaleFactor: 1,
        },
        isActive: false,
    }));
    const [isEditing, setIsEditing] = useState(false);

    const markets = [
        { value: '1HZ10V', label: 'Volatility 10 (1s)' },
        { value: '1HZ25V', label: 'Volatility 25 (1s)' },
        { value: '1HZ50V', label: 'Volatility 50 (1s)' },
        { value: '1HZ75V', label: 'Volatility 75 (1s)' },
        { value: '1HZ100V', label: 'Volatility 100 (1s)' },
        { value: 'R_100', label: 'Volatility 100 (1s) Index' },
        { value: 'R_10', label: 'Volatility 10 (1s) Index' },
        { value: 'R_25', label: 'Volatility 25 (1s) Index' },
        { value: 'R_50', label: 'Volatility 50 (1s) Index' },
        { value: 'R_75', label: 'Volatility 75 (1s) Index' },
    ];

    const digitConditions = [
        { value: 'over', label: 'Over' },
        { value: 'under', label: 'Under' },
        { value: 'matches', label: 'Matches' },
        { value: 'differs', label: 'Differs' },
    ];

    const handleSaveStrategy = () => {
        if (!currentStrategy.name) {
            return;
        }

        const newStrategy: Strategy = {
            id: isEditing && currentStrategy.id ? currentStrategy.id : Date.now().toString(),
            name: currentStrategy.name,
            market: currentStrategy.market || 'R_100',
            entryRules: {
                consecutiveTicks: currentStrategy.entryRules?.consecutiveTicks ?? 2,
                digitCondition: currentStrategy.entryRules?.digitCondition ?? 'over',
                digitValue: currentStrategy.entryRules?.digitValue ?? 3,
                digitPercentage: currentStrategy.entryRules?.digitPercentage ?? 50,
            },
            exitRules: {
                stake: currentStrategy.exitRules?.stake ?? 1,
                takeProfit: currentStrategy.exitRules?.takeProfit ?? 10,
                stopLoss: currentStrategy.exitRules?.stopLoss ?? 5,
                martingaleFactor: currentStrategy.exitRules?.martingaleFactor ?? 1,
            },
            isActive: currentStrategy.isActive ?? false,
        };

        adminStore.saveStrategy(newStrategy);
        resetForm();
    };

    const handleEditStrategy = (strategy: Strategy) => {
        setCurrentStrategy(strategy);
        setIsEditing(true);
    };

    const handleDeleteStrategy = (id: string) => {
        adminStore.deleteStrategy(id);
    };

    const handleToggleStrategy = (id: string) => {
        adminStore.toggleStrategy(id);
    };

    const resetForm = () => {
        setCurrentStrategy({
            name: '',
            market: 'R_100',
            entryRules: {
                consecutiveTicks: 2,
                digitCondition: 'over',
                digitValue: 3,
                digitPercentage: 50,
            },
            exitRules: {
                stake: 1,
                takeProfit: 10,
                stopLoss: 5,
                martingaleFactor: 1,
            },
            isActive: false,
        } as PartialStrategy);
        setIsEditing(false);
    };

    return (
        <div className='strategy-builder'>
            <div className='strategy-builder__header'>
                <h2 className='strategy-builder__title'>Strategy Builder</h2>
                <button
                    onClick={resetForm}
                    style={{
                        padding: '0.5rem 1rem',
                        background: 'var(--brand-primary, #ff444f)',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                    }}
                >
                    + New Strategy
                </button>
            </div>

            <div className='strategy-builder__content'>
                <div className='strategy-builder__form'>
                    <div className='admin-card'>
                        <h3 className='admin-card__title'>{isEditing ? 'Edit Strategy' : 'Create New Strategy'}</h3>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                    Strategy Name
                                </label>
                                <input
                                    type='text'
                                    value={currentStrategy.name || ''}
                                    onChange={e => setCurrentStrategy({ ...currentStrategy, name: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '0.5rem',
                                        border: '1px solid var(--border-normal, #e6e6e6)',
                                        borderRadius: '4px',
                                        fontSize: '0.875rem',
                                    }}
                                    placeholder='Enter strategy name'
                                />
                            </div>

                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
                                    Target Market
                                </label>
                                <select
                                    value={currentStrategy.market || 'R_100'}
                                    onChange={e => setCurrentStrategy({ ...currentStrategy, market: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '0.5rem',
                                        border: '1px solid var(--border-normal, #e6e6e6)',
                                        borderRadius: '4px',
                                        fontSize: '0.875rem',
                                    }}
                                >
                                    {markets.map(m => (
                                        <option key={m.value} value={m.value}>
                                            {m.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className='strategy-builder__section'>
                                <h4 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                                    Entry Rules
                                </h4>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Consecutive Ticks
                                        </label>
                                        <input
                                            type='number'
                                            min='1'
                                            max='10'
                                            value={currentStrategy.entryRules?.consecutiveTicks || 2}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    entryRules: {
                                                        consecutiveTicks: parseInt(e.target.value) || 2,
                                                        digitCondition:
                                                            currentStrategy.entryRules?.digitCondition || 'over',
                                                        digitValue: currentStrategy.entryRules?.digitValue || 3,
                                                        digitPercentage:
                                                            currentStrategy.entryRules?.digitPercentage || 50,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Digit Condition
                                        </label>
                                        <select
                                            value={currentStrategy.entryRules?.digitCondition || 'over'}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    entryRules: {
                                                        consecutiveTicks:
                                                            currentStrategy.entryRules?.consecutiveTicks || 2,
                                                        digitCondition: e.target.value as
                                                            | 'over'
                                                            | 'under'
                                                            | 'matches'
                                                            | 'differs',
                                                        digitValue: currentStrategy.entryRules?.digitValue || 3,
                                                        digitPercentage:
                                                            currentStrategy.entryRules?.digitPercentage || 50,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        >
                                            {digitConditions.map(c => (
                                                <option key={c.value} value={c.value}>
                                                    {c.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Digit Value
                                        </label>
                                        <input
                                            type='number'
                                            min='0'
                                            max='9'
                                            value={currentStrategy.entryRules?.digitValue || 3}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    entryRules: {
                                                        consecutiveTicks:
                                                            currentStrategy.entryRules?.consecutiveTicks || 2,
                                                        digitCondition:
                                                            currentStrategy.entryRules?.digitCondition || 'over',
                                                        digitValue: parseInt(e.target.value) || 0,
                                                        digitPercentage:
                                                            currentStrategy.entryRules?.digitPercentage || 50,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Digit Percentage Threshold (%)
                                        </label>
                                        <input
                                            type='number'
                                            min='0'
                                            max='100'
                                            value={currentStrategy.entryRules?.digitPercentage || 50}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    entryRules: {
                                                        consecutiveTicks:
                                                            currentStrategy.entryRules?.consecutiveTicks || 2,
                                                        digitCondition:
                                                            currentStrategy.entryRules?.digitCondition || 'over',
                                                        digitValue: currentStrategy.entryRules?.digitValue || 3,
                                                        digitPercentage: parseInt(e.target.value) || 50,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className='strategy-builder__section'>
                                <h4 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                                    Exit Rules & Risk Controls
                                </h4>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Stake ($)
                                        </label>
                                        <input
                                            type='number'
                                            min='0.35'
                                            step='0.01'
                                            value={currentStrategy.exitRules?.stake || 1}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    exitRules: {
                                                        stake: parseFloat(e.target.value) || 1,
                                                        takeProfit: currentStrategy.exitRules?.takeProfit || 10,
                                                        stopLoss: currentStrategy.exitRules?.stopLoss || 5,
                                                        martingaleFactor:
                                                            currentStrategy.exitRules?.martingaleFactor || 1,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Take Profit ($)
                                        </label>
                                        <input
                                            type='number'
                                            min='0'
                                            step='0.01'
                                            value={currentStrategy.exitRules?.takeProfit || 10}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    exitRules: {
                                                        stake: currentStrategy.exitRules?.stake || 1,
                                                        takeProfit: parseFloat(e.target.value) || 10,
                                                        stopLoss: currentStrategy.exitRules?.stopLoss || 5,
                                                        martingaleFactor:
                                                            currentStrategy.exitRules?.martingaleFactor || 1,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Stop Loss ($)
                                        </label>
                                        <input
                                            type='number'
                                            min='0'
                                            step='0.01'
                                            value={currentStrategy.exitRules?.stopLoss || 5}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    exitRules: {
                                                        stake: currentStrategy.exitRules?.stake || 1,
                                                        takeProfit: currentStrategy.exitRules?.takeProfit || 10,
                                                        stopLoss: parseFloat(e.target.value) || 5,
                                                        martingaleFactor:
                                                            currentStrategy.exitRules?.martingaleFactor || 1,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>

                                    <div>
                                        <label
                                            style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}
                                        >
                                            Martingale Factor
                                        </label>
                                        <input
                                            type='number'
                                            min='1'
                                            max='10'
                                            step='0.1'
                                            value={currentStrategy.exitRules?.martingaleFactor || 1}
                                            onChange={e =>
                                                setCurrentStrategy({
                                                    ...currentStrategy,
                                                    exitRules: {
                                                        stake: currentStrategy.exitRules?.stake || 1,
                                                        takeProfit: currentStrategy.exitRules?.takeProfit || 10,
                                                        stopLoss: currentStrategy.exitRules?.stopLoss || 5,
                                                        martingaleFactor: parseFloat(e.target.value) || 1,
                                                    },
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--border-normal, #e6e6e6)',
                                                borderRadius: '4px',
                                                fontSize: '0.875rem',
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                                <button
                                    onClick={handleSaveStrategy}
                                    style={{
                                        flex: 1,
                                        padding: '0.75rem',
                                        background: 'var(--brand-primary, #ff444f)',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                    }}
                                >
                                    {isEditing ? 'Update Strategy' : 'Save Strategy'}
                                </button>
                                <button
                                    onClick={resetForm}
                                    style={{
                                        flex: 1,
                                        padding: '0.75rem',
                                        background: 'var(--general-section-2, #ffffff)',
                                        color: 'var(--text-general, #333333)',
                                        border: '1px solid var(--border-normal, #e6e6e6)',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                    }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className='strategy-builder__list'>
                    <div className='admin-card'>
                        <h3 className='admin-card__title'>Saved Strategies ({adminStore.strategies.length})</h3>

                        {adminStore.strategies.length === 0 ? (
                            <p style={{ color: 'var(--text-disabled, #999999)', fontSize: '0.875rem' }}>
                                No strategies saved yet. Create your first strategy to get started.
                            </p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {adminStore.strategies.map(strategy => (
                                    <div
                                        key={strategy.id}
                                        style={{
                                            padding: '1rem',
                                            border: '1px solid var(--border-normal, #e6e6e6)',
                                            borderRadius: '4px',
                                            background: 'var(--general-section-1, #f2f3f5)',
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                marginBottom: '0.5rem',
                                            }}
                                        >
                                            <div>
                                                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                                                    {strategy.name}
                                                </h4>
                                                <p
                                                    style={{
                                                        margin: 0,
                                                        fontSize: '0.75rem',
                                                        color: 'var(--text-disabled, #999999)',
                                                    }}
                                                >
                                                    {markets.find(m => m.value === strategy.market)?.label}
                                                </p>
                                            </div>
                                            <span
                                                className={`admin-status admin-status--${strategy.isActive ? 'active' : 'inactive'}`}
                                            >
                                                <span className='admin-status__dot' />
                                                {strategy.isActive ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>

                                        <div
                                            style={{
                                                fontSize: '0.75rem',
                                                color: 'var(--text-general, #333333)',
                                                marginBottom: '0.75rem',
                                            }}
                                        >
                                            <div>
                                                <strong>Entry:</strong> {strategy.entryRules.consecutiveTicks}{' '}
                                                consecutive {strategy.entryRules.digitCondition}{' '}
                                                {strategy.entryRules.digitValue}
                                            </div>
                                            <div>
                                                <strong>Risk:</strong> ${strategy.exitRules.stake} stake | TP: $
                                                {strategy.exitRules.takeProfit} | SL: ${strategy.exitRules.stopLoss}
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <button
                                                onClick={() => handleToggleStrategy(strategy.id)}
                                                style={{
                                                    flex: 1,
                                                    padding: '0.5rem',
                                                    background: strategy.isActive
                                                        ? 'var(--general-section-2, #ffffff)'
                                                        : 'var(--brand-primary, #ff444f)',
                                                    color: strategy.isActive
                                                        ? 'var(--text-general, #333333)'
                                                        : '#ffffff',
                                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                                    borderRadius: '4px',
                                                    cursor: 'pointer',
                                                    fontSize: '0.75rem',
                                                }}
                                            >
                                                {strategy.isActive ? 'Stop' : 'Start'}
                                            </button>
                                            <button
                                                onClick={() => handleEditStrategy(strategy)}
                                                style={{
                                                    flex: 1,
                                                    padding: '0.5rem',
                                                    background: 'var(--general-section-2, #ffffff)',
                                                    color: 'var(--text-general, #333333)',
                                                    border: '1px solid var(--border-normal, #e6e6e6)',
                                                    borderRadius: '4px',
                                                    cursor: 'pointer',
                                                    fontSize: '0.75rem',
                                                }}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={() => handleDeleteStrategy(strategy.id)}
                                                style={{
                                                    flex: 1,
                                                    padding: '0.5rem',
                                                    background: '#ffe6e6',
                                                    color: '#ff444f',
                                                    border: '1px solid #ff444f',
                                                    borderRadius: '4px',
                                                    cursor: 'pointer',
                                                    fontSize: '0.75rem',
                                                }}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
});

export default StrategyBuilder;
