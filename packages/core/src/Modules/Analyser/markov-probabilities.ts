/**
 * Markov Chain Probability Calculator for Digit Analysis
 * Calculates conditional probabilities P(D_{t+1} | D_t) for digit predictions
 */

export type TMarkovTransition = {
    from: number;
    to: number;
    count: number;
    probability: number;
};

export type TMarkovMatrix = {
    transitions: TMarkovTransition[];
    evenAfterDigit: Record<number, number>; // P(EVEN | D_t)
    oddAfterDigit: Record<number, number>; // P(ODD | D_t)
    overAfterDigit: Record<number, number>; // P(OVER 4 | D_t)
    underAfterDigit: Record<number, number>; // P(UNDER 5 | D_t)
};

export type TTopPrediction = {
    digit: number;
    probability: number;
    confidence: 'high' | 'medium' | 'low';
};

/**
 * Build Markov transition matrix from digit sequence
 * @param digits - Array of last digits (0-9)
 * @returns Markov transition matrix with conditional probabilities
 */
export const buildMarkovMatrix = (digits: number[]): TMarkovMatrix => {
    if (digits.length < 2) {
        return {
            transitions: [],
            evenAfterDigit: {},
            oddAfterDigit: {},
            overAfterDigit: {},
            underAfterDigit: {},
        };
    }

    // Initialize transition counts
    const transitionCounts: Record<string, number> = {};
    const fromDigitCounts: Record<number, number> = {};

    // Count transitions
    for (let i = 0; i < digits.length - 1; i++) {
        const from = digits[i];
        const to = digits[i + 1];
        const key = `${from}->${to}`;

        transitionCounts[key] = (transitionCounts[key] || 0) + 1;
        fromDigitCounts[from] = (fromDigitCounts[from] || 0) + 1;
    }

    // Calculate probabilities
    const transitions: TMarkovTransition[] = [];
    const evenAfterDigit: Record<number, number> = {};
    const oddAfterDigit: Record<number, number> = {};
    const overAfterDigit: Record<number, number> = {};
    const underAfterDigit: Record<number, number> = {};

    Object.keys(transitionCounts).forEach(key => {
        const [from, to] = key.split('->').map(Number);
        const count = transitionCounts[key];
        const probability = count / (fromDigitCounts[from] || 1);

        transitions.push({ from, to, count, probability });
    });

    // Calculate conditional probabilities for each digit
    for (let digit = 0; digit < 10; digit++) {
        const digitTransitions = transitions.filter(t => t.from === digit);
        const total = digitTransitions.reduce((sum, t) => sum + t.count, 0);

        if (total > 0) {
            evenAfterDigit[digit] =
                digitTransitions.filter(t => t.to % 2 === 0).reduce((sum, t) => sum + t.count, 0) / total;

            oddAfterDigit[digit] =
                digitTransitions.filter(t => t.to % 2 === 1).reduce((sum, t) => sum + t.count, 0) / total;

            overAfterDigit[digit] = digitTransitions.filter(t => t.to > 4).reduce((sum, t) => sum + t.count, 0) / total;

            underAfterDigit[digit] =
                digitTransitions.filter(t => t.to < 5).reduce((sum, t) => sum + t.count, 0) / total;
        } else {
            evenAfterDigit[digit] = 0.5;
            oddAfterDigit[digit] = 0.5;
            overAfterDigit[digit] = 0.5;
            underAfterDigit[digit] = 0.5;
        }
    }

    return {
        transitions,
        evenAfterDigit,
        oddAfterDigit,
        overAfterDigit,
        underAfterDigit,
    };
};

/**
 * Get top 3 predicted digits based on current digit
 * @param currentDigit - The most recent digit
 * @param matrix - Markov transition matrix
 * @returns Top 3 predictions with probabilities
 */
export const getTopPredictions = (currentDigit: number, matrix: TMarkovMatrix): TTopPrediction[] => {
    const digitTransitions = matrix.transitions.filter(t => t.from === currentDigit);

    if (digitTransitions.length === 0) {
        // No data, return uniform distribution
        return Array.from({ length: 3 }, (_, i) => ({
            digit: i,
            probability: 0.1,
            confidence: 'low',
        }));
    }

    const total = digitTransitions.reduce((sum, t) => sum + t.count, 0);

    return digitTransitions
        .map(t => ({
            digit: t.to,
            probability: t.count / total,
            confidence: t.probability > 0.15 ? 'high' : t.probability > 0.1 ? 'medium' : 'low',
        }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, 3);
};

/**
 * Calculate expected probability for a category (even/odd/over/under)
 * @param currentDigit - Current digit
 * @param matrix - Markov transition matrix
 * @param category - Category to predict
 * @returns Probability (0-1)
 */
export const getCategoryProbability = (
    currentDigit: number,
    matrix: TMarkovMatrix,
    category: 'even' | 'odd' | 'over' | 'under'
): number => {
    switch (category) {
        case 'even':
            return matrix.evenAfterDigit[currentDigit] || 0.5;
        case 'odd':
            return matrix.oddAfterDigit[currentDigit] || 0.5;
        case 'over':
            return matrix.overAfterDigit[currentDigit] || 0.5;
        case 'under':
            return matrix.underAfterDigit[currentDigit] || 0.5;
        default:
            return 0.5;
    }
};
