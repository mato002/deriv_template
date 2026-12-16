import React from 'react';
import { useHistory } from 'react-router-dom';

import { queueWorkspaceXml, routes } from '@deriv/shared';
import { Localize } from '@deriv-com/translations';

import { MATECH_BOT_TEMPLATES } from '../FreeBots/matech-bot-templates';

import './copy-trading.scss';

const CopyTrading = () => {
    const history = useHistory();

    const copyToBuilder = (strategy: (typeof MATECH_BOT_TEMPLATES)[number]) => {
        queueWorkspaceXml(strategy.xml);
        history.push(routes.bot);
    };

    return (
        <main className='copy-trading' data-testid='dt_copy_trading'>
            <header className='copy-trading__header'>
                <div>
                    <span className='copy-trading__eyebrow'><Localize i18n_default_text='STRATEGY LIBRARY' /></span>
                    <h1><Localize i18n_default_text='Copy Trading' /></h1>
                    <p><Localize i18n_default_text='Start from a ready-made strategy, copy it into your Bot Builder, then review and adjust it for your account.' /></p>
                </div>
                <span className='copy-trading__live'><i /> <Localize i18n_default_text='Your account stays in control' /></span>
            </header>

            <section className='copy-trading__notice' aria-label='Copy trading details'>
                <span aria-hidden='true'>ⓘ</span>
                <p><Localize i18n_default_text='These are editable strategy templates. They do not mirror another trader’s live account or place trades until you run them from Bot Builder.' /></p>
            </section>

            <section className='copy-trading__section' aria-labelledby='copy-trading-strategies'>
                <div className='copy-trading__section-heading'>
                    <div><h2 id='copy-trading-strategies'><Localize i18n_default_text='Featured strategies' /></h2><p><Localize i18n_default_text='Choose a template to inspect in your workspace.' /></p></div>
                    <span>{MATECH_BOT_TEMPLATES.length} <Localize i18n_default_text='strategies' /></span>
                </div>
                <div className='copy-trading__grid'>
                    {MATECH_BOT_TEMPLATES.map(strategy => (
                        <article className='copy-trading__card' key={strategy.id}>
                            <div className='copy-trading__card-top'><span>{strategy.tag}</span><span className='copy-trading__verified'><i /> <Localize i18n_default_text='Ready to load' /></span></div>
                            <h3>{strategy.name}</h3>
                            <p>{strategy.description}</p>
                            <div className='copy-trading__meta'><span><small><Localize i18n_default_text='Market' /></small><strong>{strategy.marketLabel}</strong></span><span><small><Localize i18n_default_text='Template' /></small><strong><Localize i18n_default_text='Editable bot' /></strong></span></div>
                            <button type='button' onClick={() => copyToBuilder(strategy)}><Localize i18n_default_text='Copy to Bot Builder' /><span aria-hidden='true'>→</span></button>
                        </article>
                    ))}
                </div>
            </section>
        </main>
    );
};

export default CopyTrading;
