import React from 'react';

import { Button, Modal } from '@deriv/components';
import { Localize } from '@deriv-com/translations';

import './risk-disclaimer.scss';

const RiskDisclaimer = () => {
    const [is_open, setIsOpen] = React.useState(false);
    const close = () => setIsOpen(false);

    return (
        <>
            <button
                type='button'
                className='risk-disclaimer-trigger'
                onClick={() => setIsOpen(true)}
                aria-haspopup='dialog'
                aria-expanded={is_open}
            >
                <span aria-hidden='true'>⚠</span>
                <Localize i18n_default_text='Risk Disclaimer' />
            </button>
            <Modal
                small
                is_open={is_open}
                title={<Localize i18n_default_text='Risk Disclaimer' />}
                toggleModal={close}
                className='risk-disclaimer-modal'
                should_close_on_click_outside
                width='min(62.5rem, calc(100vw - 3.2rem))'
            >
                <Modal.Body>
                    <p>
                        <Localize i18n_default_text="Trading involves complex derivatives, such as options and contracts for difference ('CFDs'). These products may not be suitable for all clients, and trading them puts you at risk. Please make sure that you understand the following risks before trading:" />
                    </p>
                    <ul>
                        <li>
                            <Localize i18n_default_text='You may lose some or all of the money you invest in the trade.' />
                        </li>
                        <li>
                            <Localize i18n_default_text='If your trade involves currency conversion, exchange rates will affect your profit and loss.' />
                        </li>
                    </ul>
                    <p>
                        <Localize i18n_default_text='You should never trade with borrowed money or with money that you cannot afford to lose.' />
                    </p>
                </Modal.Body>
                <Modal.Footer>
                    <Button primary onClick={close}>
                        <Localize i18n_default_text='Close' />
                    </Button>
                </Modal.Footer>
            </Modal>
        </>
    );
};

export default RiskDisclaimer;
