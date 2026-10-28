import { action, makeObservable, observable } from 'mobx';
import * as Blockly from 'blockly';

import { TBotRiskLimits, TBotStats, TBotTransaction, TJournalEntry, TMatchesExecutionConfig, TRunMode, TRunSpeed } from '../Types';
import { BotEngine } from '../Engine/bot-engine';
import { setDerivSymbolCatalog } from '../Constants';

const emptyStats = (): TBotStats => ({
    total_stake: 0,
    total_payout: 0,
    number_of_runs: 0,
    contracts_lost: 0,
    contracts_won: 0,
    profit: 0,
});

const STORAGE_KEY_PREFIX = 'deriv_bot_v1';
export const BOT_ACTIVITY_EVENT = 'deriv-bot-activity';
export const BOT_COMMAND_EVENT = 'deriv-bot-command';

const readStoredList = <T>(key: string): T[] => {
    try {
        const value = localStorage.getItem(key);
        const parsed = value ? JSON.parse(value) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const persistList = <T>(key: string, value: T[]) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Keep the in-memory journal available when storage is disabled or full.
    }
};

export class BotStore {
    is_running = false;
    is_drawer_open = true;
    active_tab: 'summary' | 'transactions' | 'journal' = 'summary';
    speed: TRunSpeed = 'slow';
    run_mode: TRunMode = 'paper';
    risk_limits: TBotRiskLimits = {
        max_stake: 1,
        max_session_loss: 10,
        max_trades: 20,
        max_consecutive_losses: 5,
    };
    stats: TBotStats = emptyStats();
    transactions: TBotTransaction[] = [];
    journal: TJournalEntry[] = [];
    workspace: Blockly.WorkspaceSvg | null = null;
    engine: BotEngine | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    WS: Record<string, any> | null = null;
    currency = 'USD';
    storage_account_id = 'guest';
    run_error = '';
    run_status = 'Ready';
    matches_config: TMatchesExecutionConfig | null = null;

    constructor() {
        makeObservable(this, {
            is_running: observable,
            is_drawer_open: observable,
            active_tab: observable,
            speed: observable,
            run_mode: observable,
            risk_limits: observable,
            stats: observable,
            transactions: observable,
            journal: observable,
            run_error: observable,
            run_status: observable,
            attachSocket: action.bound,
            setWorkspace: action.bound,
            setSpeed: action.bound,
            setRunMode: action.bound,
            setRiskLimit: action.bound,
            setTab: action.bound,
            toggleDrawer: action.bound,
            setStats: action.bound,
            addJournal: action.bound,
            addTransaction: action.bound,
            updateTransaction: action.bound,
            resetSession: action.bound,
            setRunning: action.bound,
            setRunError: action.bound,
            setMatchesConfig: action.bound,
            start: action.bound,
            stop: action.bound,
        });
        if (typeof window !== 'undefined') {
            window.addEventListener(BOT_COMMAND_EVENT, event => {
                const command = (event as CustomEvent<{ command?: string }>).detail?.command;
                if (command === 'stop') this.stop();
                if (command === 'run' && this.workspace) void this.start();
                if (command === 'reset') this.resetSession();
            });
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    attachSocket(WS: Record<string, any> | null | undefined, currency: string, account_id = 'guest') {
        this.WS = WS ?? null;
        this.currency = currency;
        const activeSymbolsSocket = WS ? (typeof WS.activeSymbols === 'function' ? WS : WS.authorized) : undefined;
        const activeSymbolsApi = activeSymbolsSocket?.activeSymbols;
        if (typeof activeSymbolsApi === 'function') {
            activeSymbolsApi
                .call(activeSymbolsSocket, 'brief')
                .then(
                    (response: {
                        active_symbols?: Array<{
                            symbol: string;
                            display_name?: string;
                            market?: string;
                            submarket?: string;
                        }>;
                    }) => {
                        if (Array.isArray(response?.active_symbols)) setDerivSymbolCatalog(response.active_symbols);
                    }
                )
                .catch(() => undefined);
        }
        if (account_id !== this.storage_account_id) {
            this.storage_account_id = account_id;
            const scope = encodeURIComponent(account_id || 'guest');
            this.journal = readStoredList<TJournalEntry>(`${STORAGE_KEY_PREFIX}_${scope}_journal`).slice(0, 300);
            this.transactions = readStoredList<TBotTransaction>(`${STORAGE_KEY_PREFIX}_${scope}_transactions`).slice(
                0,
                200
            );
            try {
                const saved_stats = localStorage.getItem(`${STORAGE_KEY_PREFIX}_${scope}_stats`);
                this.stats = saved_stats ? { ...emptyStats(), ...JSON.parse(saved_stats) } : emptyStats();
            } catch {
                this.stats = emptyStats();
            }
        }
        this.publishActivity();
    }

    setWorkspace(workspace: Blockly.WorkspaceSvg | null) {
        this.workspace = workspace;
    }

    setSpeed(speed: TRunSpeed) {
        this.speed = speed;
        this.engine?.setSpeed(speed);
    }

    setRunMode(mode: TRunMode) {
        if (this.is_running) return;
        this.run_mode = mode;
    }

    setRiskLimit(key: keyof TBotRiskLimits, value: number) {
        if (this.is_running || !Number.isFinite(value) || value < 0) return;
        const normalized_value = key === 'max_trades' || key === 'max_consecutive_losses' ? Math.floor(value) : value;
        this.risk_limits = { ...this.risk_limits, [key]: normalized_value };
    }

    setTab(tab: BotStore['active_tab']) {
        this.active_tab = tab;
        this.is_drawer_open = true;
        this.publishActivity();
    }

    toggleDrawer() {
        this.is_drawer_open = !this.is_drawer_open;
    }

    setStats(stats: TBotStats) {
        this.stats = stats;
        this.publishActivity();
    }

    addJournal(entry: TJournalEntry) {
        this.journal = [entry, ...this.journal].slice(0, 300);
        this.run_status = entry.message;
        persistList(`${STORAGE_KEY_PREFIX}_${encodeURIComponent(this.storage_account_id)}_journal`, this.journal);
        this.publishActivity();
    }

    addTransaction(tx: TBotTransaction) {
        this.transactions = [tx, ...this.transactions].slice(0, 200);
        persistList(
            `${STORAGE_KEY_PREFIX}_${encodeURIComponent(this.storage_account_id)}_transactions`,
            this.transactions
        );
        this.publishActivity();
    }

    updateTransaction(id: string, patch: Partial<TBotTransaction>) {
        this.transactions = this.transactions.map(tx => (tx.id === id ? { ...tx, ...patch } : tx));
        persistList(
            `${STORAGE_KEY_PREFIX}_${encodeURIComponent(this.storage_account_id)}_transactions`,
            this.transactions
        );
        this.publishActivity();
    }

    resetSession() {
        if (this.is_running) return;
        this.stats = emptyStats();
        this.transactions = [];
        this.journal = [];
        try {
            const scope = encodeURIComponent(this.storage_account_id);
            localStorage.removeItem(`${STORAGE_KEY_PREFIX}_${scope}_journal`);
            localStorage.removeItem(`${STORAGE_KEY_PREFIX}_${scope}_transactions`);
            localStorage.removeItem(`${STORAGE_KEY_PREFIX}_${scope}_stats`);
        } catch {
            // Storage is optional; the in-memory session has still been reset.
        }
        this.run_error = '';
        this.run_status = 'Ready';
        this.publishActivity();
        this.engine?.resetStats();
    }

    setRunning(value: boolean) {
        this.is_running = value;
        this.publishActivity();
    }

    setRunError(message: string) {
        this.run_error = message;
        if (message) this.run_status = `Error: ${message}`;
        this.publishActivity();
    }

    setMatchesConfig(config: TMatchesExecutionConfig | null) {
        this.matches_config = config;
    }

    async start() {
        if (this.is_running) return;
        if (!this.workspace) {
            this.setRunError('Bot workspace is not ready. Refresh the page and try again.');
            return;
        }
        if (!this.WS) {
            this.setRunError('Trading connection is not ready. Log in and refresh the page.');
            return;
        }
        this.run_error = '';
        this.run_status = `Starting ${this.run_mode === 'paper' ? 'paper simulation' : 'live trading'}…`;
        this.publishActivity();
        this.engine = new BotEngine(
            this.WS,
            {
                onStats: stats => this.setStats(stats),
                onJournal: entry => this.addJournal(entry),
                onTransaction: tx => this.addTransaction(tx),
                onTransactionUpdate: (id, patch) => this.updateTransaction(id, patch),
            },
            this.currency,
            this.run_mode,
            this.risk_limits,
            this.run_mode === 'live'
                ? this.transactions.find(tx => tx.status === 'open' && tx.contract_id) || null
                : null,
            this.matches_config
        );
        this.matches_config = null;
        this.engine.setSpeed(this.speed);
        this.setRunning(true);
        const execution_workspace = new Blockly.Workspace();
        try {
            const workspace_xml = Blockly.Xml.workspaceToDom(this.workspace);
            Blockly.Xml.domToWorkspace(workspace_xml, execution_workspace);
            await this.engine.run(execution_workspace);
        } catch (error) {
            this.setRunError(error instanceof Error ? error.message : String(error));
        } finally {
            execution_workspace.dispose();
            this.setRunning(false);
        }
    }

    stop() {
        this.engine?.stop();
    }

    private publishActivity() {
        if (typeof window === 'undefined') return;
        const scope = encodeURIComponent(this.storage_account_id || 'guest');
        try {
            localStorage.setItem(`${STORAGE_KEY_PREFIX}_${scope}_stats`, JSON.stringify(this.stats));
            localStorage.setItem(
                `${STORAGE_KEY_PREFIX}_${scope}_activity`,
                JSON.stringify({ is_running: this.is_running, run_status: this.run_status, run_error: this.run_error })
            );
        } catch {
            // Keep the in-memory activity usable when storage is unavailable.
        }
        window.dispatchEvent(
            new CustomEvent(BOT_ACTIVITY_EVENT, {
                detail: {
                    account_id: this.storage_account_id,
                    is_running: this.is_running,
                    run_status: this.run_status,
                    run_error: this.run_error,
                    stats: this.stats,
                    transactions: this.transactions,
                    journal: this.journal,
                },
            })
        );
    }
}

export const bot_store = new BotStore();
