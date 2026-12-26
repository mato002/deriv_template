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

export type TPendingBotAction = 'quick' | 'quick_modal' | 'load';
export type TPendingMatchesConfig = {
    digits: number[];
    most_digits: number[];
    least_digits: number[];
    digit_stakes: Record<number, number>;
    alternating: boolean;
    entry_enabled: boolean;
    entry_length: number;
    entry_condition: 'all_most' | 'all_least' | 'all_either';
    entry_digits: number[];
    trade_mode: 'most' | 'least' | 'opposite_entry';
    single_trade: boolean;
    take_profit: number;
    stop_loss: number;
};
export type TPendingBotParameters = {
    symbol: string;
    mode: 'even_odd' | 'over_under' | 'match_diff';
    digit: number;
    barrier: number;
    over_under_direction?: 'over' | 'under';
    run_after_apply?: boolean;
    amount?: number;
    duration?: number;
    duration_unit?: 't' | 's' | 'm' | 'h' | 'd';
    matches?: TPendingMatchesConfig;
};

const BOT_PENDING_PARAMETERS_KEY = 'bot_pending_parameters';

export const queueBotParameters = (parameters: TPendingBotParameters) => {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(BOT_PENDING_PARAMETERS_KEY, JSON.stringify(parameters));
    window.dispatchEvent(new CustomEvent('deriv-bot-workspace-queued', { detail: { kind: 'parameters', parameters } }));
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
        const raw_matches = value.matches as Partial<TPendingMatchesConfig> | undefined;
        const valid_digits = (input: unknown) =>
            Array.isArray(input)
                ? [...new Set(input.map(Number).filter(digit => Number.isInteger(digit) && digit >= 0 && digit <= 9))]
                : [];
        const digit_stakes: Record<number, number> = {};
        Object.entries(raw_matches?.digit_stakes || {}).forEach(([digit, stake]) => {
            if (
                Number.isInteger(Number(digit)) &&
                Number(digit) >= 0 &&
                Number(digit) <= 9 &&
                Number.isFinite(Number(stake)) &&
                Number(stake) > 0
            ) {
                digit_stakes[Number(digit)] = Number(stake);
            }
        });
        const matches = raw_matches
            ? {
                  digits: valid_digits(raw_matches.digits),
                  most_digits: valid_digits(raw_matches.most_digits),
                  least_digits: valid_digits(raw_matches.least_digits),
                  digit_stakes,
                  alternating: raw_matches.alternating === true,
                  entry_enabled: raw_matches.entry_enabled === true,
                  entry_length: Math.min(50, Math.max(1, Math.floor(Number(raw_matches.entry_length) || 1))),
                  entry_condition: ['all_most', 'all_least', 'all_either'].includes(String(raw_matches.entry_condition))
                      ? (raw_matches.entry_condition as TPendingMatchesConfig['entry_condition'])
                      : ('all_most' as const),
                  entry_digits: valid_digits(raw_matches.entry_digits),
                  trade_mode: ['most', 'least', 'opposite_entry'].includes(String(raw_matches.trade_mode))
                      ? (raw_matches.trade_mode as TPendingMatchesConfig['trade_mode'])
                      : ('most' as const),
                  single_trade: raw_matches.single_trade === true,
                  take_profit: Math.max(0, Number(raw_matches.take_profit) || 0),
                  stop_loss: Math.max(0, Number(raw_matches.stop_loss) || 0),
              }
            : undefined;
        if (matches && !matches.digits.length && !matches.most_digits.length && !matches.least_digits.length)
            return null;
        return {
            ...(value as TPendingBotParameters),
            over_under_direction: value.over_under_direction === 'under' ? 'under' : 'over',
            run_after_apply: value.run_after_apply === true,
            amount:
                Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 ? Number(value.amount) : undefined,
            duration:
                Number.isFinite(Number(value.duration)) && Number(value.duration) > 0
                    ? Number(value.duration)
                    : undefined,
            duration_unit: ['t', 's', 'm', 'h', 'd'].includes(String(value.duration_unit))
                ? (value.duration_unit as TPendingBotParameters['duration_unit'])
                : undefined,
            matches,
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
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('deriv-bot-workspace-queued', { detail: { kind: 'xml', xml } }));
    }
};

export const queueQuickStrategy = () => {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(BOT_PENDING_XML_KEY);
    sessionStorage.setItem(BOT_PENDING_ACTION_KEY, 'quick');
};

export const queueQuickStrategyModal = () => {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(BOT_PENDING_XML_KEY);
    sessionStorage.setItem(BOT_PENDING_ACTION_KEY, 'quick_modal');
};

export const consumePendingWorkspace = (): { action: TPendingBotAction | null; xml: string | null } => {
    if (typeof sessionStorage === 'undefined') return { action: null, xml: null };
    const action = (sessionStorage.getItem(BOT_PENDING_ACTION_KEY) as TPendingBotAction | null) || null;
    const xml = sessionStorage.getItem(BOT_PENDING_XML_KEY);
    sessionStorage.removeItem(BOT_PENDING_ACTION_KEY);
    sessionStorage.removeItem(BOT_PENDING_XML_KEY);
    return { action, xml };
};
