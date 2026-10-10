import { Switch, Route, useRouteMatch } from 'react-router-dom';

import AdminLayout from './Components/AdminLayout';
import AdminDashboard from './Pages/AdminDashboard';
import TradeAnalysis from './Pages/TradeAnalysis';
import StrategyBuilder from './Pages/StrategyBuilder';
import AutoTraderMonitor from './Pages/AutoTraderMonitor';
import ExecutionLogs from './Pages/ExecutionLogs';
import ApiSettings from './Pages/ApiSettings';
import { AdminStoreProvider } from './Stores/admin-store-context';

import './sass/admin.scss';

const Admin = () => {
    const { path } = useRouteMatch();

    return (
        <AdminStoreProvider>
            <AdminLayout>
                <Switch>
                    <Route exact path={path}>
                        <AdminDashboard />
                    </Route>
                    <Route path={`${path}/analysis`}>
                        <TradeAnalysis />
                    </Route>
                    <Route path={`${path}/strategies`}>
                        <StrategyBuilder />
                    </Route>
                    <Route path={`${path}/auto-trader`}>
                        <AutoTraderMonitor />
                    </Route>
                    <Route path={`${path}/logs`}>
                        <ExecutionLogs />
                    </Route>
                    <Route path={`${path}/settings`}>
                        <ApiSettings />
                    </Route>
                </Switch>
            </AdminLayout>
        </AdminStoreProvider>
    );
};

export default Admin;

export { AdminDashboard, TradeAnalysis, StrategyBuilder, AutoTraderMonitor, ExecutionLogs, ApiSettings };
