import React from 'react';

import Digit from './digit';
import LastDigitPointer from './last-digit-pointer';

type TLastDigitSelectorProps = {
    digits: number[];
    digit_stats: number[];
    is_disabled?: boolean;
    invalid_digit?: number | null;
    latest_digit?: number | null;
    onDigitSelect?: (digit: number) => void;
    selected_digit?: number;
};

const LastDigitSelector = ({
    digits = [],
    digit_stats,
    is_disabled,
    invalid_digit,
    latest_digit = null,
    onDigitSelect,
    selected_digit,
}: TLastDigitSelectorProps) => {
    const container_ref = React.useRef<HTMLDivElement>(null);
    const digit_refs = React.useRef<(HTMLDivElement | null)[]>([]);
    const [pointer_position, setPointerPosition] = React.useState<{ left: number; top: number } | null>(null);

    const has_stats = digit_stats.length > 0;
    const max_stat = has_stats ? Math.max(...digit_stats) : null;
    const min_stat = has_stats ? Math.min(...digit_stats) : null;

    const updatePointerPosition = React.useCallback(() => {
        if (latest_digit === null || latest_digit === undefined || latest_digit < 0 || latest_digit > 9) {
            setPointerPosition(null);
            return;
        }

        const digit_el = digit_refs.current[latest_digit];
        const container = container_ref.current;

        if (!digit_el || !container) {
            setPointerPosition(null);
            return;
        }

        const digit_rect = digit_el.getBoundingClientRect();
        const container_rect = container.getBoundingClientRect();

        setPointerPosition({
            left: digit_rect.left - container_rect.left + digit_rect.width / 2,
            top: digit_rect.bottom - container_rect.top + 2,
        });
    }, [latest_digit]);

    React.useLayoutEffect(() => {
        updatePointerPosition();
    }, [updatePointerPosition, digit_stats, selected_digit]);

    React.useEffect(() => {
        window.addEventListener('resize', updatePointerPosition);
        return () => window.removeEventListener('resize', updatePointerPosition);
    }, [updatePointerPosition]);

    return (
        <div className='last-digit-prediction__selector' ref={container_ref}>
            {[...Array(2).keys()].map(row_key => (
                <div key={row_key} className='last-digit-prediction__selector-row'>
                    {digits.slice(row_key * 5, (row_key + 1) * 5).map(digit => (
                        <Digit
                            key={digit}
                            ref={el => {
                                digit_refs.current[digit] = el;
                            }}
                            digit={digit}
                            digit_stats={digit_stats}
                            is_active={selected_digit === digit}
                            is_disabled={is_disabled || digit === invalid_digit}
                            is_latest={latest_digit === digit}
                            is_max={has_stats ? digit_stats[digit] === max_stat : false}
                            is_min={has_stats ? digit_stats[digit] === min_stat : false}
                            is_selected={selected_digit === digit}
                            onClick={onDigitSelect}
                        />
                    ))}
                </div>
            ))}
            <LastDigitPointer position={pointer_position} />
        </div>
    );
};

export default LastDigitSelector;
