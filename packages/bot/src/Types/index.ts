export type TPassthrough = {
    root_store: unknown;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    WS: Record<string, any>;
};

export type TDurationUnit = 't' | 's' | 'm' | 'h' | 'd';

export type TTradeOptions = {
    market: string;
    submarket: string;
    symbol: string;
    trade_category: string;
    trade_type: string;
    contract_type: string;
    candle_interval: number;
    restart_buy_on_error: boolean;
    restart_last_trade_on_error: boolean;
    duration: number;
    duration_unit: TDurationUnit;
    amount: number;
    currency: string;
    growth_rate?: number;
    multiplier?: number;
    take_profit?: number;
    stop_loss?: number;
    barrier?: string;
    prediction?: string;
};

export type TJournalEntry = {
    id: string;
    time: number;
    type: 'info' | 'success' | 'error' | 'notify';
    message: string;
    color?: 'blue' | 'green' | 'red' | 'yellow';
};

export type TBotTransaction = {
    id: string;
    contract_id?: number;
    reference?: string;
    trade_type: string;
    symbol?: string;
    currency?: string;
    contract_type?: string;
    barrier?: string;
    current_value?: number;
    duration?: number;
    duration_unit?: TDurationUnit;
    can_sell?: boolean;
    started_at?: number;
    expires_at?: number;
    ticks_elapsed?: number;
    entry_spot?: number | string;
    exit_spot?: number | string;
    buy_price: number;
    payout?: number;
    profit?: number;
    status: 'open' | 'won' | 'lost' | 'error';
    time: number;
};

export type TBotStats = {
    total_stake: number;
    total_payout: number;
    number_of_runs: number;
    contracts_lost: number;
    contracts_won: number;
    profit: number;
};

export type TRunSpeed = 'slow' | 'normal' | 'fast';
export type TRunMode = 'paper' | 'live';

export type TBotRiskLimits = {
    max_stake: number;
    max_session_loss: number;
    max_trades: number;
    max_consecutive_losses: number;
};

export type TMatchesExecutionConfig = {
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

export type TTick = {
    epoch: number;
    quote: number;
    quote_text?: string;
};

export type TBlockLike = {
    type: string;
    getFieldValue: (name: string) => string | number | boolean | null;
    getInputTargetBlock: (name: string) => TBlockLike | null;
    getNextBlock: () => TBlockLike | null;
    getChildren?: (ordered: boolean) => TBlockLike[];
};
