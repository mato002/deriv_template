import React from 'react';

import { admin_store, AdminStore } from './admin-store';

const AdminStoreContext = React.createContext<AdminStore>(admin_store);

export const AdminStoreProvider = ({ children }: { children: React.ReactNode }) => {
    return <AdminStoreContext.Provider value={admin_store}>{children}</AdminStoreContext.Provider>;
};

export const useAdminStore = () => React.useContext(AdminStoreContext);
