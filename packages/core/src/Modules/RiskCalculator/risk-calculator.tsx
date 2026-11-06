import React from 'react';

import { Text } from '@deriv/components';
import { Localize } from '@deriv-com/translations';

import { convertDisplayAmount, useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';

const RiskCalculator = () => {
    const { currency, usd_kes_rate, formatAmount } = useDisplayMoney();
    const [capital, setCapital] = React.useState(10);
    const [risk_percent, setRiskPercent] = React.useState(3.5);
    const [losses, setLosses] = React.useState(3);
    const [multiplier, setMultiplier] = React.useState(2);
    const [target_percent, setTargetPercent] = React.useState(10);

    const start_stake = capital * (risk_percent / 100);
    const stakes = Array.from({ length: losses + 1 }, (_, index) => start_stake * multiplier ** index);
    const exposure = stakes.reduce((total, stake) => total + stake, 0);
    const risk_ratio = capital > 0 ? (exposure / capital) * 100 : 0;
    const take_profit = capital * (target_percent / 100);
    const money = (value: number) => formatAmount(value, 'USD');
    const setNumber = (setter: (value: number) => void, min: number, max: number) =>
        (event: React.ChangeEvent<HTMLInputElement>) => {
            const value = Number(event.target.value);
            setter(Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min);
        };

    return (
        <main className='risk-calculator' data-testid='dt_risk_calculator'>
            <header className='risk-calculator__header'>
                <div className='risk-calculator__badge' aria-hidden='true'>🛡</div>
                <div>
                    <Text as='h1' size='l' weight='bold'><Localize i18n_default_text='Risk Calculator' /></Text>
                    <Text size='xs' className='risk-calculator__muted'>
                        <Localize i18n_default_text='Plan your trades, manage risk, and protect your capital.' />
                    </Text>
                </div>
                <span className='risk-calculator__plan'><Localize i18n_default_text='Stake Plan' /></span>
            </header>

            <section className='risk-calculator__inputs' aria-label='Risk settings'>
                <label className='risk-calculator__field'>
                    <span><Localize i18n_default_text='Capital' /></span>
                    <div className='risk-calculator__input-wrap'>{currency}<input type='number' min='0.01' step='0.01' value={convertDisplayAmount(capital, 'USD', currency, usd_kes_rate).toFixed(2)} onChange={event => {
                        const displayed = Number(event.target.value);
                        const usd_value = convertDisplayAmount(displayed, currency, 'USD', usd_kes_rate);
                        setCapital(Number.isFinite(usd_value) ? Math.max(0.01, usd_value) : 0.01);
                    }} /></div>
                    <small><Localize i18n_default_text='Total trading capital' /></small>
                </label>
                <label className='risk-calculator__field'>
                    <span><Localize i18n_default_text='Max consecutive losses' /></span>
                    <input type='number' min='0' max='20' step='1' value={losses} onChange={setNumber(setLosses, 0, 20)} />
                    <small><Localize i18n_default_text='Number of losses in a row' /></small>
                </label>
                <div className='risk-calculator__exposure'>
                    <span><Localize i18n_default_text='Capital at risk' /></span>
                    <strong>{money(exposure)}</strong>
                    <small>{risk_ratio.toFixed(0)}% <Localize i18n_default_text='of your capital' /></small>
                </div>
            </section>

            <section className='risk-calculator__controls' aria-label='Stake plan settings'>
                <label className='risk-calculator__metric risk-calculator__metric--blue'>
                    <span><Localize i18n_default_text='Start stake (% of capital)' /></span>
                    <strong>{money(start_stake)}</strong>
                    <input aria-label='Start stake percent' type='number' min='0.01' max='100' step='0.1' value={risk_percent} onChange={setNumber(setRiskPercent, 0.01, 100)} />
                </label>
                <label className='risk-calculator__metric risk-calculator__metric--green'>
                    <span><Localize i18n_default_text='Take profit (% of capital)' /></span>
                    <strong>{money(take_profit)}</strong>
                    <input aria-label='Take profit percent' type='number' min='0' max='1000' step='1' value={target_percent} onChange={setNumber(setTargetPercent, 0, 1000)} />
                </label>
                <div className='risk-calculator__metric risk-calculator__metric--red'>
                    <span><Localize i18n_default_text='Stop loss exposure' /></span>
                    <strong>{money(exposure)}</strong>
                    <small>{risk_ratio.toFixed(1)}% <Localize i18n_default_text='of capital' /></small>
                </div>
                <label className='risk-calculator__metric risk-calculator__metric--purple'>
                    <span><Localize i18n_default_text='Stake multiplier' /></span>
                    <strong>x{multiplier}</strong>
                    <input aria-label='Stake multiplier' type='number' min='1' max='10' step='0.1' value={multiplier} onChange={setNumber(setMultiplier, 1, 10)} />
                </label>
            </section>

            <section className='risk-calculator__progression'>
                <div className='risk-calculator__section-title'>
                    <Text weight='bold'><Localize i18n_default_text='Stake progression' /></Text>
                    <span>{multiplier}x <Localize i18n_default_text='multiplier' /></span>
                </div>
                <div className='risk-calculator__steps'>
                    {stakes.map((stake, index) => (
                        <div className='risk-calculator__step' key={index}>
                            <b>{index + 1}</b>
                            <strong>{money(stake)}</strong>
                            <small>{index === 0 ? <Localize i18n_default_text='Start' /> : <Localize i18n_default_text={`After Loss ${index}`} />}</small>
                        </div>
                    ))}
                </div>
                <div className='risk-calculator__total'>
                    <div><span><Localize i18n_default_text='Total exposure' /></span><strong>{money(exposure)} / {money(capital)}</strong></div>
                    <div className='risk-calculator__bar'><i style={{ width: `${Math.min(100, risk_ratio)}%` }} /><b>{risk_ratio.toFixed(0)}%</b></div>
                </div>
            </section>

            <aside className='risk-calculator__notice' role='note'>
                <strong>⚠</strong>
                <p><Localize i18n_default_text={`If you lose all ${stakes.length} trades, your estimated exposure is ${money(exposure)} (${risk_ratio.toFixed(0)}% of your capital). Trade responsibly and never risk more than you can afford to lose.`} /></p>
            </aside>
        </main>
    );
};

export default RiskCalculator;
