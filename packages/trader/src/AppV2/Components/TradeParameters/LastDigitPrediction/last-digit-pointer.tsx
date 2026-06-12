import clsx from 'clsx';

import { LegacyTrendUpIcon } from '@deriv/quill-icons';

type TLastDigitPointer = {
    position: { left: number; top: number } | null;
};

const LastDigitPointer = ({ position }: TLastDigitPointer) => {
    if (!position) return null;

    return (
        <span
            className='last-digit-prediction__pointer'
            style={{ transform: `translate3d(calc(${position.left}px - 50%), ${position.top}px, 0px)` }}
            data-testid='dt_last_digit_pointer'
        >
            <LegacyTrendUpIcon className='last-digit-prediction__pointer-icon' fill='var(--color-status-neutral)' iconSize='xs' />
        </span>
    );
};

export default LastDigitPointer;
