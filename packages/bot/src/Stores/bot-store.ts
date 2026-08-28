import { action, makeObservable, observable } from 'mobx';
import * as Blockly from 'blockly';

import { TBotStats, TBotTransaction, TJournalEntry, TRunSpeed } from '../Types';
import { BotEngine } from '../Engine/bot-engine';

const emptyStats = (): TBotStats => ({
    total_stake: 0,
    total_payout: 0,
    number_of_runs: 0,
    contracts_lost: 0,
    contracts_won: 0,
    profit: 0,
});

export class BotStore {
    is_running = false;
    is_drawer_open = true;
    active_tab: 'summary' | 'transactions' | 'journal' = 'summary';
    speed: TRunSpeed = 'slow';
    stats: TBotStats = emptyStats();
    transactions: TBotTransaction[] = [];
    journal: TJournalEntry[] = [];
    workspace: Blockly.WorkspaceSvg | null = null;
    engine: BotEngine | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    WS: Record<string, any> | null = null;
    currency = 'USD';
    run_error = '';

    constructor() {
        makeObservable(this, {
            is_running: observable,
            is_drawer_open: observable,
            active_tab: observable,
            speed: observable,
            stats: observable,
            transactions: observable,
            journal: observable,
            run_error: observable,
            attachSocket: action.bound,
            setWorkspace: action.bound,
            setSpeed: action.bound,
            setTab: action.bound,
            toggleDrawer: action.bound,
            setStats: action.bound,
            addJournal: action.bound,
            addTransaction: action.bound,
            updateTransaction: action.bound,
            resetSession: action.bound,
            setRunning: action.bound,
            setRunError: action.bound,
            start: action.bound,
            stop: action.bound,
        });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    attachSocket(WS: Record<string, any>, currency: string) {
        this.WS = WS;
        this.currency = currency;
    }

    setWorkspace(workspace: Blockly.WorkspaceSvg | null) {
        this.workspace = workspace;
    }

    setSpeed(speed: TRunSpeed) {
        this.speed = speed;
        this.engine?.setSpeed(speed);
    }

    setTab(tab: BotStore['active_tab']) {
        this.active_tab = tab;
        this.is_drawer_open = true;
    }

    toggleDrawer() {
        this.is_drawer_open = !this.is_drawer_open;
    }

    setStats(stats: TBotStats) {
        this.stats = stats;
    }

    addJournal(entry: TJournalEntry) {
        this.journal = [entry, ...this.journal].slice(0, 300);
    }

    addTransaction(tx: TBotTransaction) {
        this.transactions = [tx, ...this.transactions].slice(0, 200);
    }

    updateTransaction(id: string, patch: Partial<TBotTransaction>) {
        this.transactions = this.transactions.map(tx => (tx.id === id ? { ...tx, ...patch } : tx));
    }

    resetSession() {
        if (this.is_running) return;
        this.stats = emptyStats();
        this.transactions = [];
        this.journal = [];
        this.run_error = '';
        this.engine?.resetStats();
    }

    setRunning(value: boolean) {
        this.is_running = value;
    }

    setRunError(message: string) {
        this.run_error = message;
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
        this.engine = new BotEngine(
            this.WS,
            {
                onStats: stats => this.setStats(stats),
                onJournal: entry => this.addJournal(entry),
                onTransaction: tx => this.addTransaction(tx),
                onTransactionUpdate: (id, patch) => this.updateTransaction(id, patch),
            },
            this.currency
        );
        this.engine.setSpeed(this.speed);
        this.setRunning(true);
        try {
            await this.engine.run(this.workspace);
        } catch (error) {
            this.setRunError(error instanceof Error ? error.message : String(error));
        } finally {
            this.setRunning(false);
        }
    }

    stop() {
        this.engine?.stop();
        this.setRunning(false);
    }
}

export const bot_store = new BotStore();
