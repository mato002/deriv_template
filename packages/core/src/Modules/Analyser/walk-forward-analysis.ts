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

/**
 * Replays one-step predictions in time order. Every prediction at index i is
 * formed only from quotes before i; the current quote is used only as outcome.
 */
export const analyseWalkForward = (
    quotes: number[],
    minimumTrainingTicks = 100,
    quotePrecision?: number
): TWalkForwardAnalysis => {
    const digits = quotes.map(quote => lastDigitFromQuote(quote, quotePrecision));
    const minimum = Math.max(20, minimumTrainingTicks);
    let matchCorrect = 0;
    let matchBaselineCorrect = 0;
    let overCorrect = 0;
    let overBaselineCorrect = 0;
    let directionCorrect = 0;
    let directionBaselineCorrect = 0;
    let directionObservations = 0;
    let observations = 0;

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

        // Laplace smoothing avoids treating an unseen transition as impossible.
        const predictedDigit = Array.from({ length: 10 }, (_, digit) => digit).sort(
            (left, right) => (priorTransitions.get(right) || 0) - (priorTransitions.get(left) || 0)
        )[0];
        const targetDigit = digits[index];
        const priorMostCommonDigit = majority(history);
        matchCorrect += Number(predictedDigit === targetDigit);
        matchBaselineCorrect += Number(priorMostCommonDigit === targetDigit);

        const isOver = (digit: number) => Number(digit > 4);
        const priorOverRate = history.reduce((sum, digit) => sum + isOver(digit), 0) / history.length;
        const conditionalOverRate = history.reduce((sum, digit, i) => {
            return i > 0 && history[i - 1] === priorDigit ? sum + isOver(digit) : sum;
        }, 0);
        const conditionalCount = history.slice(1).filter((_, i) => history[i] === priorDigit).length;
        const smoothedOverProbability = (conditionalOverRate + 1) / (conditionalCount + 2);
        const predictedOver = Number(smoothedOverProbability >= 0.5);
        const targetOver = isOver(targetDigit);
        overCorrect += Number(predictedOver === targetOver);
        overBaselineCorrect += Number(Number(priorOverRate >= 0.5) === targetOver);

        const directionHistory = quotes.slice(start, index);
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
        const upProbability = (conditionalMoves.up + 1) / (conditionalMoves.count + 2);
        const predictedUp = Number(upProbability >= 0.5);
        if (quotes[index] !== quotes[index - 1]) {
            const targetUp = Number(quotes[index] > quotes[index - 1]);
            directionCorrect += Number(predictedUp === targetUp);
            directionBaselineCorrect += Number(Number(directionBaselineUpRate >= 0.5) === targetUp);
            directionObservations += 1;
        }
        observations += 1;
    }

    return {
        matches: metric(matchCorrect, matchBaselineCorrect, observations, 0.1),
        overUnder: metric(overCorrect, overBaselineCorrect, observations, 0.5),
        riseFall: metric(directionCorrect, directionBaselineCorrect, directionObservations, 0.5),
        trainingTicks: Math.min(Math.max(quotes.length - 1, 0), 500),
    };
};
