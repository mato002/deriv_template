import React from 'react';

import { Button, Modal, Text } from '@deriv/components';
import { StandaloneShieldCheckRegularIcon } from '@deriv/quill-icons';
import { Localize } from '@deriv-com/translations';

import { convertDisplayAmount, useDisplayMoney } from '../../App/Components/Layout/Header/currency-display';

const RiskCalculator = () => {
    const { currency, usd_kes_rate, formatAmount } = useDisplayMoney();
    const [capital, setCapital] = React.useState(30);
    const [is_disclaimer_open, setDisclaimerOpen] = React.useState(false);
    const risk_percent = 2;
    const [losses, setLosses] = React.useState(3);
    const multiplier = 2;
    const target_percent = 10;
    const currency_symbol = currency === 'KES' ? 'Ksh' : '$';

    const start_stake = capital * (risk_percent / 100);
    const stakes = Array.from({ length: losses + 1 }, (_, index) => start_stake * multiplier ** index);
    const exposure = stakes.reduce((total, stake) => total + stake, 0);
    const risk_ratio = capital > 0 ? (exposure / capital) * 100 : 0;
    const take_profit = capital * (target_percent / 100);
    const money = (value: number) => formatAmount(value, 'USD');
    const setNumber =
        (setter: (value: number) => void, min: number, max: number) => (event: React.ChangeEvent<HTMLInputElement>) => {
            const value = Number(event.target.value);
            setter(Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min);
        };

    return (
        <main className='risk-calculator' data-testid='dt_risk_calculator'>
            <h1 className='risk-calculator__page-title'>
                <Localize i18n_default_text='Risk Management' />
            </h1>
            <div className='risk-calculator__card'>
                <header className='risk-calculator__header'>
                    <div className='risk-calculator__badge' aria-hidden='true'>
                        <StandaloneShieldCheckRegularIcon iconSize='sm' fill='currentColor' />
                    </div>
                    <div>
                        <Text as='h2' size='m' weight='bold'>
                            <Localize i18n_default_text='Risk Calculator' />
                        </Text>
                        <Text size='xs' className='risk-calculator__muted'>
                            <Localize i18n_default_text='Plan your trades, manage risk, and protect your capital.' />
                        </Text>
                    </div>
                    <span className='risk-calculator__plan'>
                        <StandaloneShieldCheckRegularIcon iconSize='sm' fill='currentColor' />
                        <Localize i18n_default_text='Balanced Plan' />
                    </span>
                </header>

                <section className='risk-calculator__inputs' aria-label='Risk settings'>
                    <label className='risk-calculator__field'>
                        <span className='risk-calculator__field-heading'>
                            <Localize i18n_default_text='Capital' />
                            <span
                                className='risk-calculator__info'
                                title='Total funds you have allocated to trading.'
                                aria-label='Capital information'
                            >
                                i
                            </span>
                        </span>
                        <div className='risk-calculator__input-wrap'>
                            <span>{currency_symbol}</span>
                            <input
                                type='number'
                                min='0.01'
                                step='0.01'
                                value={convertDisplayAmount(capital, 'USD', currency, usd_kes_rate).toFixed(2)}
                                onChange={event => {
                                    const displayed = Number(event.target.value);
                                    const usd_value = convertDisplayAmount(displayed, currency, 'USD', usd_kes_rate);
                                    setCapital(Number.isFinite(usd_value) ? Math.max(0.01, usd_value) : 0.01);
                                }}
                            />
                        </div>
                        <small>
                            <Localize i18n_default_text='Total trading capital' />
                        </small>
                    </label>
                    <label className='risk-calculator__field'>
                        <span className='risk-calculator__field-heading'>
                            <Localize i18n_default_text='Max consecutive losses' />
                            <span
                                className='risk-calculator__info'
                                title='How many losses in a row to include in the stake plan.'
                                aria-label='Consecutive losses information'
                            >
                                i
                            </span>
                        </span>
                        <div className='risk-calculator__stepper'>
                            <button
                                type='button'
                                aria-label='Reduce consecutive losses'
                                onClick={() => setLosses(current => Math.max(0, current - 1))}
                            >
                                −
                            </button>
                            <input
                                type='number'
                                min='0'
                                max='20'
                                step='1'
                                value={losses}
                                onChange={setNumber(setLosses, 0, 20)}
                            />
                            <button
                                type='button'
                                aria-label='Increase consecutive losses'
                                onClick={() => setLosses(current => Math.min(20, current + 1))}
                            >
                                +
                            </button>
                        </div>
                        <small>
                            <Localize i18n_default_text='Number of losses in a row' />
                        </small>
                    </label>
                    <div className='risk-calculator__exposure'>
                        <div>
                            <span>
                                <Localize i18n_default_text='Capital at risk' />
                            </span>
                            <strong>{money(exposure)}</strong>
                            <small>
                                {risk_ratio.toFixed(0)}% <Localize i18n_default_text='of your capital' />
                            </small>
                        </div>
                        <div
                            className='risk-calculator__gauge'
                            style={{ background: `conic-gradient(#16c76a ${Math.min(100, risk_ratio)}%, #f4f6f7 0)` }}
                        >
                            <span>{risk_ratio.toFixed(0)}%</span>
                        </div>
                    </div>
                </section>

                <section className='risk-calculator__controls' aria-label='Stake plan settings'>
                    <label className='risk-calculator__metric risk-calculator__metric--blue'>
                        <span>
                            <i aria-hidden='true'>⌁</i>
                            <Localize i18n_default_text='Start stake' />
                        </span>
                        <strong>{money(start_stake)}</strong>
                        <small>
                            {risk_percent}% <Localize i18n_default_text='of capital' />
                        </small>
                    </label>
                    <label className='risk-calculator__metric risk-calculator__metric--green'>
                        <span>
                            <i aria-hidden='true'>◎</i>
                            <Localize i18n_default_text='Take profit' />
                        </span>
                        <strong>{money(take_profit)}</strong>
                        <small>
                            {target_percent}% <Localize i18n_default_text='target' />
                        </small>
                    </label>
                    <div className='risk-calculator__metric risk-calculator__metric--red'>
                        <span>
                            <i aria-hidden='true'>⚠</i>
                            <Localize i18n_default_text='Stop loss' />
                        </span>
                        <strong>{money(exposure)}</strong>
                        <small>
                            {risk_ratio.toFixed(1)}% <Localize i18n_default_text='of capital' />
                        </small>
                    </div>
                    <div className='risk-calculator__metric risk-calculator__metric--purple'>
                        <span>
                            <i aria-hidden='true'>⟳</i>
                            <Localize i18n_default_text='Multiplier' />
                        </span>
                        <strong>x{multiplier}</strong>
                        <small>
                            <Localize i18n_default_text='Martingale factor' />
                        </small>
                    </div>
                </section>

                <section className='risk-calculator__progression'>
                    <div className='risk-calculator__section-title'>
                        <Text weight='bold'>
                            <Localize i18n_default_text='Stake progression' />
                        </Text>
                        <span>
                            {multiplier}x <Localize i18n_default_text='multiplier' />
                        </span>
                    </div>
                    <div className='risk-calculator__steps'>
                        {stakes.map((stake, index) => (
                            <div className='risk-calculator__step' key={index}>
                                <b>{index + 1}</b>
                                <strong>{money(stake)}</strong>
                                <small>
                                    {index === 0 ? (
                                        <Localize i18n_default_text='Start' />
                                    ) : (
                                        <Localize i18n_default_text={`After Loss ${index}`} />
                                    )}
                                </small>
                            </div>
                        ))}
                    </div>
                    <div className='risk-calculator__total'>
                        <div>
                            <span>
                                <Localize i18n_default_text='Total exposure' />
                            </span>
                            <strong>
                                {money(exposure)} / {money(capital)}
                            </strong>
                        </div>
                        <div className='risk-calculator__bar'>
                            <i style={{ width: `${Math.min(100, risk_ratio)}%` }} />
                            <b>{risk_ratio.toFixed(0)}%</b>
                        </div>
                    </div>
                </section>

                <aside className='risk-calculator__notice' role='note'>
                    <strong>⚠</strong>
                    <p>
                        <Localize
                            i18n_default_text={`If you lose all ${stakes.length} trades, your estimated exposure is ${money(exposure)} (${risk_ratio.toFixed(0)}% of your capital). Trade responsibly and never risk more than you can afford to lose.`}
                        />
                    </p>
                    <button
                        className='risk-calculator__notice-action'
                        type='button'
                        onClick={() => setDisclaimerOpen(true)}
                    >
                        <Localize i18n_default_text='Risk Disclaimer' />
                        <span aria-hidden='true'>›</span>
                    </button>
                </aside>
                <Modal
                    is_open={is_disclaimer_open}
                    title={<Localize i18n_default_text='Risk Disclaimer' />}
                    toggleModal={() => setDisclaimerOpen(false)}
                    className='risk-calculator__disclaimer-modal'
                    should_close_on_click_outside
                    width='min(62.5rem, calc(100vw - 3.2rem))'
                >
                    <Modal.Body>
                        <p>
                            <Localize i18n_default_text='Trading involves complex derivatives. You may lose some or all of the money you put into a trade.' />
                        </p>
                        <p>
                            <Localize i18n_default_text='Currency conversion rates can affect your results. Never trade with borrowed money or with money you cannot afford to lose.' />
                        </p>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button primary onClick={() => setDisclaimerOpen(false)}>
                            <Localize i18n_default_text='Close' />
                        </Button>
                    </Modal.Footer>
                </Modal>
            </div>
        </main>
    );
};

export default RiskCalculator;
