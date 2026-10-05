import React from 'react';

import { observer } from '@deriv/stores';

import './admin-dashboard.scss';

const AdminDashboard = observer(() => {
    return (
        <div className='admin-dashboard'>
            <h2 className='admin-dashboard__title'>Dashboard Overview</h2>

            <div className='admin-grid admin-grid--4'>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>0</div>
                    <div className='admin-stat__label'>Active Strategies</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>0</div>
                    <div className='admin-stat__label'>Total Trades</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>0%</div>
                    <div className='admin-stat__label'>Win Rate</div>
                </div>
                <div className='admin-card admin-stat'>
                    <div className='admin-stat__value'>$0.00</div>
                    <div className='admin-stat__label'>Total Profit</div>
                </div>
            </div>

            <div className='admin-grid admin-grid--2'>
                <div className='admin-card'>
                    <h3 className='admin-card__title'>Quick Actions</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <button
                            style={{
                                padding: '0.75rem 1rem',
                                background: 'var(--brand-primary, #ff444f)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.875rem',
                            }}
                        >
                            Create New Strategy
                        </button>
                        <button
                            style={{
                                padding: '0.75rem 1rem',
                                background: 'var(--general-section-2, #ffffff)',
                                color: 'var(--text-general, #333333)',
                                border: '1px solid var(--border-normal, #e6e6e6)',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.875rem',
                            }}
                        >
                            View Execution Logs
                        </button>
                        <button
                            style={{
                                padding: '0.75rem 1rem',
                                background: 'var(--general-section-2, #ffffff)',
                                color: 'var(--text-general, #333333)',
                                border: '1px solid var(--border-normal, #e6e6e6)',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '0.875rem',
                            }}
                        >
                            Configure API Settings
                        </button>
                    </div>
                </div>

                <div className='admin-card'>
                    <h3 className='admin-card__title'>System Status</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>WebSocket Connection</span>
                            <span className='admin-status admin-status--inactive'>
                                <span className='admin-status__dot'></span>
                                Disconnected
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Strategy Engine</span>
                            <span className='admin-status admin-status--inactive'>
                                <span className='admin-status__dot'></span>
                                Idle
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Tick Stream</span>
                            <span className='admin-status admin-status--inactive'>
                                <span className='admin-status__dot'></span>
                                Stopped
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div className='admin-card'>
                <h3 className='admin-card__title'>Recent Activity</h3>
                <p style={{ color: 'var(--text-disabled, #999999)', fontSize: '0.875rem' }}>
                    No recent activity to display.
                </p>
            </div>
        </div>
    );
});

export default AdminDashboard;
