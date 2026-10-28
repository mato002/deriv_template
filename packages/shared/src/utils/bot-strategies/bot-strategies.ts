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
export type TPendingBotParameters = {
    symbol: string;
    mode: 'even_odd' | 'over_under' | 'match_diff';
    digit: number;
    barrier: number;
    over_under_direction?: 'over' | 'under';
    run_after_apply?: boolean;
    amount?: number;
};

const BOT_PENDING_PARAMETERS_KEY = 'bot_pending_parameters';

export const queueBotParameters = (parameters: TPendingBotParameters) => {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(BOT_PENDING_PARAMETERS_KEY, JSON.stringify(parameters));
};

export const consumePendingBotParameters = (): TPendingBotParameters | null => {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(BOT_PENDING_PARAMETERS_KEY);
    sessionStorage.removeItem(BOT_PENDING_PARAMETERS_KEY);
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as Partial<TPendingBotParameters>;
        if (
            typeof value.symbol !== 'string' ||
            !['even_odd', 'over_under', 'match_diff'].includes(String(value.mode)) ||
            !Number.isInteger(value.digit) ||
            Number(value.digit) < 0 ||
            Number(value.digit) > 9 ||
            !Number.isInteger(value.barrier) ||
            Number(value.barrier) < 0 ||
            Number(value.barrier) > 9
        ) {
            return null;
        }
        return {
            ...(value as TPendingBotParameters),
            over_under_direction: value.over_under_direction === 'under' ? 'under' : 'over',
            run_after_apply: value.run_after_apply === true,
            amount: Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 ? Number(value.amount) : undefined,
        };
    } catch {
        return null;
    }
};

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
