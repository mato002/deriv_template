import RunPanel from '@deriv/bot/src/Components/RunPanel/RunPanel';

// Keep the platform-wide panel on the same BotStore as the builder so trades,
// summaries, transactions, and journal entries stay in sync across navigation.
const BotActivityPanel = () => <RunPanel />;

export default BotActivityPanel;
