import { lastDigitFromQuote } from './digit-scan';

export type TWalkForwardMetric = {
    observations: number;
    modelAccuracy: number;
    baselineAccuracy: number;
    chanceAccuracy: number;
    accuracyLift: number;
};

export type TWalkForwardAnalysis = {
    matches: TWalkForwardMetric;
    overUnder: TWalkForwardMetric;
    riseFall: TWalkForwardMetric;
    trainingTicks: number;
};

export type TNextDigitForecast = {
    digit: number;
    historicalProbability: number;
    transitionSamples: number;
    probabilities: number[];
};

const metric = (
    correct: number,
    baselineCorrect: number,
    observations: number,
    chance: number
): TWalkForwardMetric => ({
    observations,
    modelAccuracy: observations ? correct / observations : 0,
    baselineAccuracy: observations ? baselineCorrect / observations : 0,
    chanceAccuracy: chance,
    accuracyLift: observations ? (correct - baselineCorrect) / observations : 0,
});

const majority = (values: number[]) => {
    const counts = new Map<number, number>();
    values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
    return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? 0;
};

const predictNextDigit = (digits: number[]): TNextDigitForecast | null => {
    if (digits.length < 2) return null;
    const priorDigit = digits[digits.length - 1];
    const transitions = Array.from({ length: 10 }, () => 0);
    let transitionSamples = 0;
    for (let index = 1; index < digits.length; index++) {
        if (digits[index - 1] === priorDigit) {
            transitions[digits[index]] += 1;
            transitionSamples += 1;
        }
    }
    const digit = transitions.indexOf(Math.max(...transitions));
    const probabilities = transitions.map(count => (count + 1) / (transitionSamples + 10));
    return {
        digit,
        historicalProbability: probabilities[digit],
        transitionSamples,
        probabilities,
    };
};

/** Predicts one digit using only transitions observed after the current digit. */
export const forecastNextDigit = (quotes: Array<number | string>): TNextDigitForecast | null =>
    predictNextDigit(quotes.map(quote => lastDigitFromQuote(quote)));

/**
 * Replays one-step predictions in time order. Every prediction at index i is
 * formed only from quotes before i; the current quote is used only as outcome.
 */
export const analyseWalkForward = (
    quotes: Array<number | string>,
    quotePrecision?: number,
    minimumTrainingTicks = 100
): TWalkForwardAnalysis => {
    const digits = quotes.map(quote => lastDigitFromQuote(quote, quotePrecision));
    const minimum = Math.max(20, minimumTrainingTicks);
    let matchCorrect = 0;
    let matchBaselineCorrect = 0;
    let observations = 0;
    let overCorrect = 0;
    let overBaselineCorrect = 0;
    let overObservations = 0;
    let directionCorrect = 0;
    let directionBaselineCorrect = 0;
    let directionObservations = 0;

    for (let index = minimum; index < quotes.length; index++) {
        const start = Math.max(0, index - 500);
        const history = digits.slice(start, index);
        const priorDigit = digits[index - 1];
        const priorTransitions = new Map<number, number>();
        for (let i = 1; i < history.length; i++) {
            if (history[i - 1] === priorDigit) {
                const target = history[i];
                priorTransitions.set(target, (priorTransitions.get(target) || 0) + 1);
            }
        }

        const transition_samples = [...priorTransitions.values()].reduce((sum, count) => sum + count, 0);
        // Only score forecasts when the training history has seen this transition
        // context at least once; arbitrary tie-break guesses are excluded.
        if (transition_samples > 0) {
            const transition_counts = Array.from({ length: 10 }, (_, digit) => priorTransitions.get(digit) || 0);
            const predictedDigit = transition_counts.indexOf(Math.max(...transition_counts));
            const targetDigit = digits[index];
            const priorMostCommonDigit = majority(history);
            matchCorrect += Number(predictedDigit === targetDigit);
            matchBaselineCorrect += Number(priorMostCommonDigit === targetDigit);
            observations += 1;
        }

        const isOver = (digit: number) => Number(digit > 4);
        const priorOverRate = history.reduce((sum, digit) => sum + isOver(digit), 0) / history.length;
        const conditionalOverRate = history.reduce((sum, digit, i) => {
            return i > 0 && history[i - 1] === priorDigit ? sum + isOver(digit) : sum;
        }, 0);
        const conditionalCount = history.slice(1).filter((_, i) => history[i] === priorDigit).length;
        const predictedOver = Number((conditionalOverRate + 1) / (conditionalCount + 2) >= 0.5);
        const targetOver = isOver(digits[index]);
        overCorrect += Number(predictedOver === targetOver);
        overBaselineCorrect += Number(Number(priorOverRate >= 0.5) === targetOver);
        overObservations += 1;

        const directionHistory = quotes.slice(start, index).map(Number);
        const upMoves = directionHistory
            .slice(1)
            .reduce((sum, quote, i) => sum + Number(quote > directionHistory[i]), 0);
        const directionCount = Math.max(directionHistory.length - 1, 0);
        const directionBaselineUpRate = directionCount ? upMoves / directionCount : 0.5;
        const conditionalMoves = directionHistory.slice(1).reduce(
            (result, quote, i) => {
                const prior = directionHistory[i];
                if (lastDigitFromQuote(prior) === priorDigit) {
                    result.count += 1;
                    result.up += Number(quote > prior);
                }
                return result;
            },
            { count: 0, up: 0 }
        );
        const predictedUp = Number((conditionalMoves.up + 1) / (conditionalMoves.count + 2) >= 0.5);
        const priorQuote = Number(quotes[index - 1]);
        const currentQuote = Number(quotes[index]);
        if (currentQuote !== priorQuote) {
            const targetUp = Number(currentQuote > priorQuote);
            directionCorrect += Number(predictedUp === targetUp);
            directionBaselineCorrect += Number(Number(directionBaselineUpRate >= 0.5) === targetUp);
            directionObservations += 1;
        }
    }

    return {
        matches: metric(matchCorrect, matchBaselineCorrect, observations, 0.1),
        overUnder: metric(overCorrect, overBaselineCorrect, overObservations, 0.5),
        riseFall: metric(directionCorrect, directionBaselineCorrect, directionObservations, 0.5),
        trainingTicks: Math.min(Math.max(quotes.length - 1, 0), 500),
    };
};
