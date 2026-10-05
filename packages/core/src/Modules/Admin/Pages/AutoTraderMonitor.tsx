import React, { useEffect } from 'react';

import { observer } from '@deriv/stores';
import { useAdminStore } from '../Stores/admin-store-context';
import { strategyExecutionEngine } from '../Services/strategy-execution';

import './auto-trader-monitor.scss';

const AutoTraderMonitor = observer(() => {
    const adminStore = useAdminStore();

    useEffect(() => {
        // Attach WebSocket to strategy engine (will be done when API is configured)
        // strategyExecutionEngine.attachWebSocket(ws);
    }, []);

    const handleStartStop = () => {
        if (!adminStore.isRunning) {
            // Start trading
            adminStore.setRunning(true);

            // Start tick stream for active strategies
            const activeStrategies = adminStore.strategies.filter(s => s.isActive);
            if (activeStrategies.length > 0) {
                const market = activeStrategies[0].market;
                strategyExecutionEngine.startTickStream(market);
            }
        } else {
            // Stop trading
            adminStore.setRunning(false);
            strategyExecutionEngine.stopTickStream();
        }
    };

    const formatTimestamp = (timestamp: number) => {
        return new Date(timestamp).toLocaleTimeString();
    };

    return (
        <div className='auto-trader-monitor'>
            <div className='auto-trader-monitor__header'>
                <h2 className='auto-trader-monitor__title'>Auto-Trader Monitor</h2>
                <button
                    onClick={handleStartStop}
                    className={`auto-trader-monitor__toggle ${adminStore.isRunning ? 'running' : ''}`}
                    style={{
                        padding: '0.75rem 1.5rem',
                        background: adminStore.isRunning ? '#ff444f' : '#00a792',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                        fontWeight: 600,
                    }}
                >
                    {adminStore.isRunning ? '⏹ Stop Trading' : '▶ Start Trading'}
                </button>
            </div>

            <div className='admin-grid admin-grid--4'>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>{adminStore.stats.activeStrategies}</div>
                    <div className='admin-stat__label'>Active Strategies</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>{adminStore.stats.totalTrades}</div>
                    <div className='admin-stat__label'>Total Trades</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>{adminStore.stats.winRate.toFixed(1)}%</div>
                    <div className='admin-stat__label'>Win Rate</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div
                        className='admin-stat__value'
                        style={{ color: adminStore.stats.totalProfit >= 0 ? '#00a792' : '#ff444f' }}
                    >
                        ${adminStore.stats.totalProfit.toFixed(2)}
                    </div>
                    <div className='admin-stat__label'>Total Profit</div>
                </div>
            </div>

            <div className='admin-grid admin-grid--2'>
                <div className='admin-card'>
                    <h3 className='admin-card__title'>Live Status</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.75rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>Trading Status</span>
                            <span
                                className={`admin-status admin-status--${adminStore.isRunning ? 'active' : 'inactive'}`}
                            >
                                <span className='admin-status__dot'></span>
                                {adminStore.isRunning ? 'Running' : 'Stopped'}
                            </span>
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.75rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>Current Tick</span>
                            <span
                                style={{
                                    fontSize: '1.5rem',
                                    fontWeight: 700,
                                    color: 'var(--brand-primary, #ff444f)',
                                }}
                            >
                                {adminStore.currentTick}
                            </span>
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.75rem',
                                background: 'var(--general-section-1, #f2f3f5)',
                                borderRadius: '4px',
                            }}
                        >
                            <span style={{ fontSize: '0.875rem' }}>Strategy Engine</span>
                            <span
                                className={`admin-status admin-status--${adminStore.isRunning ? 'active' : 'inactive'}`}
                            >
                                <span className='admin-status__dot'></span>
                                {adminStore.isRunning ? 'Monitoring' : 'Idle'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className='admin-card'>
                    <h3 className='admin-card__title'>Performance Metrics</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                            <span>Average Trade Duration</span>
                            <span style={{ fontWeight: 600 }}>--</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                            <span>Best Streak</span>
                            <span style={{ fontWeight: 600 }}>--</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                            <span>Worst Streak</span>
                            <span style={{ fontWeight: 600 }}>--</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem' }}>
                            <span>Profit Factor</span>
                            <span style={{ fontWeight: 600 }}>--</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className='admin-card'>
                <h3 className='admin-card__title'>Recent Trade Logs</h3>
                {adminStore.tradeLogs.length === 0 ? (
                    <p style={{ color: 'var(--text-disabled, #999999)', fontSize: '0.875rem' }}>
                        No trade logs yet. Start trading to see activity.
                    </p>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-normal, #e6e6e6)' }}>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Time</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Strategy</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Market</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Entry</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Stake</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Profit</th>
                                    <th style={{ padding: '0.75rem', textAlign: 'left' }}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {adminStore.tradeLogs.map(log => (
                                    <tr
                                        key={log.id}
                                        style={{ borderBottom: '1px solid var(--border-normal, #e6e6e6)' }}
                                    >
                                        <td style={{ padding: '0.75rem' }}>{formatTimestamp(log.timestamp)}</td>
                                        <td style={{ padding: '0.75rem' }}>{log.strategy}</td>
                                        <td style={{ padding: '0.75rem' }}>{log.market}</td>
                                        <td style={{ padding: '0.75rem' }}>{log.entry}</td>
                                        <td style={{ padding: '0.75rem' }}>${log.stake.toFixed(2)}</td>
                                        <td
                                            style={{
                                                padding: '0.75rem',
                                                color: log.profit >= 0 ? '#00a792' : '#ff444f',
                                                fontWeight: 600,
                                            }}
                                        >
                                            ${log.profit.toFixed(2)}
                                        </td>
                                        <td style={{ padding: '0.75rem' }}>
                                            <span
                                                className={`admin-status admin-status--${log.status === 'won' ? 'active' : 'error'}`}
                                            >
                                                {log.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
});

export default AutoTraderMonitor;
