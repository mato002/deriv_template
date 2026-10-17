export const lastDigitFromQuote = (quote: number | string, precision?: number): number => {
    const text = typeof precision === 'number' ? Number(quote).toFixed(precision) : String(quote);
    const digits = text.replace(/[^\d]/g, '');
    return Number(digits[digits.length - 1] || 0);
};

export type TDigitScan = {
    sample_size: number;
    latest: number;
    counts: number[];
    even: number;
    odd: number;
    over: number;
    under: number;
    matches: number;
    hottest: number;
    coldest: number;
    even_streak: number;
    odd_streak: number;
};

export const analyseDigits = (quotes: Array<number | string>, barrier = 4, match_digit = 0): TDigitScan => {
    const digits = quotes.map(quote => lastDigitFromQuote(quote));
    const counts = Array.from({ length: 10 }, () => 0);
    digits.forEach(digit => {
        counts[digit] += 1;
    });

    const even = digits.filter(digit => digit % 2 === 0).length;
    const odd = digits.length - even;
    const over = digits.filter(digit => digit > barrier).length;
    const under = digits.filter(digit => digit < barrier).length;
    const matches = digits.filter(digit => digit === match_digit).length;

    let hottest = 0;
    let coldest = 0;
    counts.forEach((count, digit) => {
        if (count >= counts[hottest]) hottest = digit;
        if (count <= counts[coldest]) coldest = digit;
    });

    let even_streak = 0;
    let odd_streak = 0;
    for (let i = digits.length - 1; i >= 0; i--) {
        if (digits[i] % 2 === 0) {
            if (odd_streak) break;
            even_streak += 1;
        } else {
            if (even_streak) break;
            odd_streak += 1;
        }
    }

    return {
        sample_size: digits.length,
        latest: digits[digits.length - 1] ?? 0,
        counts,
        even,
        odd,
        over,
        under,
        matches,
        hottest,
        coldest,
        even_streak,
        odd_streak,
    };
};

export const pct = (part: number, total: number) => (total ? Math.round((part / total) * 1000) / 10 : 0);
