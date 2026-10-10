import { useHistory } from 'react-router-dom';

import { observer } from '@deriv/stores';
import { useAdminStore } from '../Stores/admin-store-context';

import './admin-dashboard.scss';

const AdminDashboard = observer(() => {
    const adminStore = useAdminStore();
    const history = useHistory();
    const recentTrades = adminStore.tradeLogs.slice(0, 5);

    return (
        <div className='admin-dashboard'>
            <h2 className='admin-dashboard__title'>Dashboard Overview</h2>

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
                    <div className='admin-stat__value'>${adminStore.stats.totalProfit.toFixed(2)}</div>
                    <div className='admin-stat__label'>Total Profit</div>
                </div>
            </div>

            <div className='admin-grid admin-grid--2'>
                <div className='admin-card'>
                    <h3 className='admin-card__title'>Quick Actions</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <button
                            type='button'
                            onClick={() => history.push('/admin/analysis')}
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
                            Analyze market
                        </button>
                        <button
                            type='button'
                            onClick={() => history.push('/admin/strategies')}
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
                            type='button'
                            onClick={() => history.push('/admin/logs')}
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
                            type='button'
                            onClick={() => history.push('/admin/settings')}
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
                            <span
                                className={`admin-status admin-status--${
                                    adminStore.wsConnectionStatus === 'connected' ? 'active' : 'inactive'
                                }`}
                            >
                                <span className='admin-status__dot' />
                                {adminStore.wsConnectionStatus === 'connected' ? 'Connected' : 'Not connected'}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Strategy Engine</span>
                            <span
                                className={`admin-status admin-status--${adminStore.isRunning ? 'active' : 'inactive'}`}
                            >
                                <span className='admin-status__dot' />
                                {adminStore.isRunning ? 'Running' : 'Idle'}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Tick Stream</span>
                            <span
                                className={`admin-status admin-status--${adminStore.tickStreamActive ? 'active' : 'inactive'}`}
                            >
                                <span className='admin-status__dot' />
                                {adminStore.tickStreamActive ? 'Active' : 'Stopped'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div className='admin-card'>
                <h3 className='admin-card__title'>Recent Activity</h3>
                {recentTrades.length ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                            <thead>
                                <tr>
                                    <th scope='col'>Time</th>
                                    <th scope='col'>Strategy</th>
                                    <th scope='col'>Market</th>
                                    <th scope='col'>Status</th>
                                    <th scope='col'>Profit</th>
                                </tr>
                            </thead>
                            <tbody>
                                {recentTrades.map(trade => (
                                    <tr key={trade.id}>
                                        <td>{new Date(trade.timestamp).toLocaleString()}</td>
                                        <td>{trade.strategy}</td>
                                        <td>{trade.market}</td>
                                        <td>{trade.status}</td>
                                        <td>${trade.profit.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p style={{ color: 'var(--text-disabled, #999999)', fontSize: '0.875rem' }}>
                        No locally saved trade activity yet.
                    </p>
                )}
            </div>
        </div>
    );
});

export default AdminDashboard;
