import React from 'react';

import { Localize } from '@deriv-com/translations';

import './account-login-gate.scss';

type TAccountLoginGateProps = {
    onLogin: () => void;
};

const AccountLoginGate = ({ onLogin }: TAccountLoginGateProps) => (
    <main className='account-login-gate'>
        <section className='account-login-gate__card' aria-labelledby='account-login-gate-title'>
            <div className='account-login-gate__lock' aria-hidden='true'>🔒</div>
            <span className='account-login-gate__badge'>
                <Localize i18n_default_text='Restricted access' />
            </span>
            <h1 id='account-login-gate-title'>
                <Localize i18n_default_text='Welcome back.' />
            </h1>
            <p>
                <Localize i18n_default_text='Log in to your Deriv account to unlock this trading tool.' />
            </p>
            <button type='button' className='account-login-gate__login' onClick={onLogin}>
                <Localize i18n_default_text='Log in to continue' />
                <span aria-hidden='true'>→</span>
            </button>
            <div className='account-login-gate__benefits'>
                <span><i aria-hidden='true'>♧</i><Localize i18n_default_text='Secure access' /></span>
                <span><i aria-hidden='true'>ϟ</i><Localize i18n_default_text='Real-time sync' /></span>
                <span><i aria-hidden='true'>⌁</i><Localize i18n_default_text='Pro analytics' /></span>
            </div>
        </section>
    </main>
);

export default AccountLoginGate;
