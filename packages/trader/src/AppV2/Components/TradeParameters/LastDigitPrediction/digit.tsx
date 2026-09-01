import React from 'react';
import clsx from 'clsx';

import { CaptionText, Skeleton, Text } from '@deriv-com/quill-ui';
import { useDevice } from '@deriv-com/ui';

import LastDigitStat from './last-digit-stat';

type TDigitsProps = {
    is_active?: boolean;
    is_disabled?: boolean;
    is_latest?: boolean;
    is_max?: boolean;
    is_min?: boolean;
    is_selected?: boolean;
    digit: number;
    digit_stats: number[];
    onClick?: (digit: number) => void;
};

const Digit = React.forwardRef<HTMLDivElement, TDigitsProps>(
    ({ digit, digit_stats = [], is_active, is_disabled, is_latest, is_max, is_min, is_selected, onClick }, ref) => {
        const { isDesktop } = useDevice();
        const stats = digit_stats.length ? digit_stats[digit] : null;
        const percentage = stats ? (stats * 100) / 1000 : null;
        const display_percentage = percentage && !isNaN(percentage) ? parseFloat(percentage.toFixed(1)) : null;

        if (digit === undefined || digit === null || isNaN(digit)) return null;

        return (
            <div ref={ref} className={clsx('digit', is_latest && 'digit--latest')} data-testid={`dt_digit_${digit}`}>
                <button
                    className={clsx(
                        'digit__circle',
                        is_active && 'digit__circle--active',
                        is_latest && 'digit__circle--latest',
                        is_disabled && 'digit__circle--disabled'
                    )}
                    disabled={is_disabled}
                    onClick={() => onClick?.(digit)}
                    name='last_digit'
                    type='button'
                    aria-label={digit.toString()}
                >
                    <LastDigitStat
                        is_max={is_max}
                        is_min={is_min}
                        is_selected={is_selected}
                        percentage={display_percentage}
                    />
                    <Text
                        size={isDesktop ? 'md' : 'lg'}
                        className='digit__value'
                        color={is_disabled ? 'quill-typography__color--disabled' : ''}
                    >
                        {digit}
                    </Text>
                </button>
                {display_percentage ? (
                    <CaptionText
                        size='sm'
                        className={clsx('percentage', is_max && 'percentage--max', is_min && 'percentage--min')}
                        data-testid='dt_digit_stats_percentage'
                    >
                        {display_percentage}%
                    </CaptionText>
                ) : (
                    <Skeleton.Square width={36} height={12} rounded />
                )}
            </div>
        );
    }
);

Digit.displayName = 'Digit';

export default Digit;
