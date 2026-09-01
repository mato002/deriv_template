export const BOT_WORKSPACE_STORAGE_KEY = 'bot_workspace_xml';
export const BOT_SAVED_STRATEGIES_KEY = 'bot_saved_strategies';
export const BOT_PENDING_XML_KEY = 'bot_pending_xml';
export const BOT_PENDING_ACTION_KEY = 'bot_pending_action';

export type TSavedStrategy = {
    id: string;
    name: string;
    xml: string;
    updated_at: number;
};

export type TPendingBotAction = 'quick' | 'load';

const safeParse = <T>(value: string | null, fallback: T): T => {
    if (!value) return fallback;
    try {
        return JSON.parse(value) as T;
    } catch {
        return fallback;
    }
};

export const getSavedStrategies = (): TSavedStrategy[] => {
    if (typeof localStorage === 'undefined') return [];
    const list = safeParse<TSavedStrategy[]>(localStorage.getItem(BOT_SAVED_STRATEGIES_KEY), []);
    return [...list].sort((a, b) => b.updated_at - a.updated_at);
};

export const saveStrategy = (name: string, xml: string, id?: string): TSavedStrategy => {
    const list = getSavedStrategies();
    const strategy: TSavedStrategy = {
        id: id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: name.trim() || 'Untitled strategy',
        xml,
        updated_at: Date.now(),
    };
    const next = [strategy, ...list.filter(item => item.id !== strategy.id)].slice(0, 20);
    localStorage.setItem(BOT_SAVED_STRATEGIES_KEY, JSON.stringify(next));
    localStorage.setItem(BOT_WORKSPACE_STORAGE_KEY, xml);
    return strategy;
};

export const deleteStrategy = (id: string) => {
    const next = getSavedStrategies().filter(item => item.id !== id);
    localStorage.setItem(BOT_SAVED_STRATEGIES_KEY, JSON.stringify(next));
};

export const setActiveWorkspaceXml = (xml: string) => {
    localStorage.setItem(BOT_WORKSPACE_STORAGE_KEY, xml);
};

export const queueWorkspaceXml = (xml: string) => {
    if (typeof sessionStorage === 'undefined') {
        setActiveWorkspaceXml(xml);
        return;
    }
    sessionStorage.setItem(BOT_PENDING_XML_KEY, xml);
    sessionStorage.setItem(BOT_PENDING_ACTION_KEY, 'load');
    setActiveWorkspaceXml(xml);
};

export const queueQuickStrategy = () => {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(BOT_PENDING_XML_KEY);
    sessionStorage.setItem(BOT_PENDING_ACTION_KEY, 'quick');
};

export const consumePendingWorkspace = (): { action: TPendingBotAction | null; xml: string | null } => {
    if (typeof sessionStorage === 'undefined') return { action: null, xml: null };
    const action = (sessionStorage.getItem(BOT_PENDING_ACTION_KEY) as TPendingBotAction | null) || null;
    const xml = sessionStorage.getItem(BOT_PENDING_XML_KEY);
    sessionStorage.removeItem(BOT_PENDING_ACTION_KEY);
    sessionStorage.removeItem(BOT_PENDING_XML_KEY);
    return { action, xml };
};
