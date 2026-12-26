import React from 'react';
import TradeAnimation from '@/components/trade-animation';

const RunStrategy = () => {
    const [stake, setStake] = React.useState('1');
    const [currency, setCurrency] = React.useState('USD');

    React.useEffect(() => {
        const on_activity = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.data?.type !== 'deriv-bot-activity-sync') return;
            const amount = Number(event.data.activity?.stake_amount);
            if (Number.isFinite(amount) && amount > 0) setStake(String(amount));
            if (event.data.activity?.currency) setCurrency(String(event.data.activity.currency));
        };
        window.addEventListener('message', on_activity);
        return () => window.removeEventListener('message', on_activity);
    }, []);

    const setBuilderStake = (value: string) => {
        setStake(value);
        const amount = Number(value);
        if (Number.isFinite(amount) && amount > 0) {
            window.parent?.postMessage({ type: 'deriv-bot-set-stake', amount }, window.location.origin);
        }
    };

    return (
        <div className='toolbar__section bot-shared-run-strategy' data-testid='dt_run_strategy'>
            <label className='bot-shared-run-strategy__stake'>
                <span>Stake</span>
                <input
                    aria-label='Stake amount'
                    inputMode='decimal'
                    min='0.01'
                    step='any'
                    type='number'
                    value={stake}
                    onChange={event => setBuilderStake(event.target.value)}
                />
                <span>{currency}</span>
            </label>
            <TradeAnimation className='toolbar__animation' />
        </div>
    );
};

export default RunStrategy;
