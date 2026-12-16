import { useLocation, useHistory } from 'react-router-dom';
import classNames from 'classnames';

import { observer, useStore } from '@deriv/stores';

import './admin-layout.scss';

interface AdminLayoutProps {
    children: React.ReactNode;
}

const AdminLayout: React.FC<AdminLayoutProps> = observer(({ children }) => {
    const { ui } = useStore();
    const { is_dark_mode_on } = ui;
    const location = useLocation();
    const history = useHistory();

    const navItems = [
        { path: '/admin/analysis', label: 'Trade Analysis', icon: 'A' },
        { path: '/admin', label: 'Dashboard', icon: '📊' },
        { path: '/admin/strategies', label: 'Strategy Builder', icon: '🎯' },
        { path: '/admin/auto-trader', label: 'Auto-Trader Monitor', icon: '🤖' },
        { path: '/admin/logs', label: 'Execution Logs', icon: '📝' },
        { path: '/admin/settings', label: 'Deployment Settings', icon: '⚙️' },
    ];

    const handleNavClick = (path: string) => {
        history.push(path);
    };

    const getActivePath = () => {
        const pathname = location.pathname;
        if (pathname.startsWith('/admin/analysis')) return '/admin/analysis';
        if (pathname.startsWith('/admin/strategies')) return '/admin/strategies';
        if (pathname.startsWith('/admin/auto-trader')) return '/admin/auto-trader';
        if (pathname.startsWith('/admin/logs')) return '/admin/logs';
        if (pathname.startsWith('/admin/settings')) return '/admin/settings';
        return '/admin';
    };

    const activePath = getActivePath();

    return (
        <div className={classNames('admin-panel', { dark: is_dark_mode_on })}>
            <header className='admin-header'>
                <div>
                    <h1 className='admin-header__title'>Trading Operator Console</h1>
                    <p className='admin-header__subtitle'>Market analysis and strategy tools</p>
                </div>
                <div className='admin-header__actions'>
                    <button
                        onClick={() => history.push('/')}
                        className='admin-header__back-btn'
                        style={{
                            background: 'rgba(255, 255, 255, 0.2)',
                            border: 'none',
                            color: '#ffffff',
                            padding: '0.5rem 1rem',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '0.875rem',
                        }}
                    >
                        ← Back to Trading
                    </button>
                </div>
            </header>

            <div className='admin-content'>
                <aside className='admin-sidebar'>
                    <nav className='admin-sidebar__nav'>
                        {navItems.map(item => (
                            <div
                                key={item.path}
                                className={classNames('admin-sidebar__item', {
                                    'admin-sidebar__item--active': activePath === item.path,
                                })}
                                onClick={() => handleNavClick(item.path)}
                            >
                                <span className='admin-sidebar__item__icon'>{item.icon}</span>
                                <span className='admin-sidebar__item__label'>{item.label}</span>
                            </div>
                        ))}
                    </nav>
                </aside>

                <main className='admin-main'>
                    <div className='admin-page'>{children}</div>
                </main>
            </div>

            <footer className='admin-footer'>
                <p>© 2024 Deriv Admin Panel - Dynamic Strategy Manager v1.0.0</p>
            </footer>
        </div>
    );
});

export default AdminLayout;
