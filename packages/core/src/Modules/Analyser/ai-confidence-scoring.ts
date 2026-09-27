/**
 * AI Confidence Scoring Algorithm
 * Combines Markov probabilities, trend momentum, and streak exhaustion
 * into a unified Trade Confidence Score (0-100%)
 */

import type { TAIDigitScan } from './use-ai-digit-scan';

export type TTradeSignal = {
    score: number; // 0-100
    bias: 'even' | 'odd' | 'over' | 'under' | 'neutral';
    confidence: 'high' | 'medium' | 'low';
    recommendation: string;
    contractType: string;
    duration: string;
    strength: number; // 0-1
};

export type TStreakExhaustion = {
    streak: number;
    exhaustionProbability: number;
    isExhausted: boolean;
};

/**
 * Calculate streak exhaustion probability using binomial distribution
 * @param streak - Current streak length
 * @param probability - Base probability of the streak continuing
 * @returns Exhaustion probability and status
 */
export const calculateStreakExhaustion = (streak: number, probability: number = 0.5): TStreakExhaustion => {
    if (streak < 3) {
        return { streak, exhaustionProbability: 0, isExhausted: false };
    }

    // Probability of continuing this streak for N more ticks
    // Using geometric distribution: P(X >= k) = (1-p)^k
    const continuationProbability = probability ** streak;
    const exhaustionProbability = 1 - continuationProbability;

    return {
        streak,
        exhaustionProbability,
        isExhausted: exhaustionProbability > 0.85, // 85% threshold
    };
};

/**
 * Calculate trend momentum based on recent digit distribution
 * @param counts - Digit counts
 * @param recentCounts - Recent digit counts (last 100 ticks)
 * @returns Momentum score (-1 to 1)
 */
export const calculateTrendMomentum = (counts: number[], recentCounts: number[]): number => {
    if (counts.length === 0 || recentCounts.length === 0) return 0;

    const total = counts.reduce((sum, c) => sum + c, 0);
    const recentTotal = recentCounts.reduce((sum, c) => sum + c, 0);

    if (total === 0 || recentTotal === 0) return 0;

    // Calculate momentum as the correlation between recent and overall distribution
    let momentum = 0;
    for (let i = 0; i < 10; i++) {
        const overallPct = counts[i] / total;
        const recentPct = recentCounts[i] / recentTotal;
        momentum += (recentPct - overallPct) * (i > 4 ? 1 : -1);
    }

    return Math.max(-1, Math.min(1, momentum));
};

/**
 * Calculate AI confidence score combining multiple factors
 * @param scan - AI digit scan data
 * @returns Trade signal with confidence score
 */
export const calculateAIConfidence = (scan: TAIDigitScan): TTradeSignal => {
    const {
        evenProbability,
        oddProbability,
        overProbability,
        underProbability,
        even_streak,
        odd_streak,
        over_streak,
        under_streak,
        topPredictions,
    } = scan;

    // Calculate streak exhaustion
    const evenExhaustion = calculateStreakExhaustion(even_streak, evenProbability);
    const oddExhaustion = calculateStreakExhaustion(odd_streak, oddProbability);
    const overExhaustion = calculateStreakExhaustion(over_streak, overProbability);
    const underExhaustion = calculateStreakExhaustion(under_streak, underProbability);

    // Base scores from Markov probabilities
    const evenScore = evenProbability * 100;
    const oddScore = oddProbability * 100;
    const overScore = overProbability * 100;
    const underScore = underProbability * 100;

    // Adjust scores based on streak exhaustion
    let adjustedEvenScore = evenScore;
    let adjustedOddScore = oddScore;
    let adjustedOverScore = overScore;
    let adjustedUnderScore = underScore;

    if (evenExhaustion.isExhausted) {
        adjustedEvenScore -= evenExhaustion.exhaustionProbability * 30;
        adjustedOddScore += evenExhaustion.exhaustionProbability * 30;
    }

    if (oddExhaustion.isExhausted) {
        adjustedOddScore -= oddExhaustion.exhaustionProbability * 30;
        adjustedEvenScore += oddExhaustion.exhaustionProbability * 30;
    }

    if (overExhaustion.isExhausted) {
        adjustedOverScore -= overExhaustion.exhaustionProbability * 30;
        adjustedUnderScore += overExhaustion.exhaustionProbability * 30;
    }

    if (underExhaustion.isExhausted) {
        adjustedUnderScore -= underExhaustion.exhaustionProbability * 30;
        adjustedOverScore += underExhaustion.exhaustionProbability * 30;
    }

    // Boost score if top prediction has high confidence
    if (topPredictions.length > 0 && topPredictions[0].confidence === 'high') {
        const topDigit = topPredictions[0].digit;
        if (topDigit % 2 === 0) {
            adjustedEvenScore += 15;
        } else {
            adjustedOddScore += 15;
        }
        if (topDigit > 4) {
            adjustedOverScore += 15;
        } else {
            adjustedUnderScore += 15;
        }
    }

    // Determine the strongest bias
    const scores = {
        even: adjustedEvenScore,
        odd: adjustedOddScore,
        over: adjustedOverScore,
        under: adjustedUnderScore,
    };

    const maxScore = Math.max(...Object.values(scores));
    const minScore = Math.min(...Object.values(scores));
    const bestBias = (Object.keys(scores).find(key => scores[key as keyof typeof scores] === maxScore) || 'neutral') as
        | 'even'
        | 'odd'
        | 'over'
        | 'under'
        | 'neutral';

    // Calculate final confidence score
    let finalScore = maxScore;
    const scoreRange = maxScore - minScore;

    // Reduce confidence if scores are too close (high noise)
    if (scoreRange < 20) {
        finalScore = 50 + (scoreRange / 20) * 25;
    }

    // Ensure score is within bounds
    finalScore = Math.max(0, Math.min(100, finalScore));

    // Determine confidence level
    let confidence: 'high' | 'medium' | 'low';
    if (finalScore >= 75) {
        confidence = 'high';
    } else if (finalScore >= 50) {
        confidence = 'medium';
    } else {
        confidence = 'low';
    }

    // Generate recommendation
    let recommendation = '';
    let contractType = '';
    let duration = '';

    if (confidence === 'high') {
        if (bestBias === 'even') {
            recommendation = `HIGH BIAS: EVEN (${finalScore.toFixed(0)}% confidence)`;
            contractType = 'DIGITEVEN';
            duration = '1 Tick';
        } else if (bestBias === 'odd') {
            recommendation = `HIGH BIAS: ODD (${finalScore.toFixed(0)}% confidence)`;
            contractType = 'DIGITODD';
            duration = '1 Tick';
        } else if (bestBias === 'over') {
            recommendation = `HIGH BIAS: OVER 4 (${finalScore.toFixed(0)}% confidence)`;
            contractType = 'DIGITOVER';
            duration = '1 Tick';
        } else if (bestBias === 'under') {
            recommendation = `HIGH BIAS: UNDER 5 (${finalScore.toFixed(0)}% confidence)`;
            contractType = 'DIGITUNDER';
            duration = '1 Tick';
        }
    } else if (confidence === 'medium') {
        recommendation = `MODERATE PATTERN: ${bestBias.toUpperCase()} (${finalScore.toFixed(0)}% confidence)`;
        contractType =
            bestBias === 'even'
                ? 'DIGITEVEN'
                : bestBias === 'odd'
                  ? 'DIGITODD'
                  : bestBias === 'over'
                    ? 'DIGITOVER'
                    : 'DIGITUNDER';
        duration = '1 Tick';
    } else {
        recommendation = 'NEUTRAL / HIGH NOISE MARKET - Wait for clearer signal';
        contractType = 'NONE';
        duration = 'N/A';
    }

    return {
        score: finalScore,
        bias: bestBias,
        confidence,
        recommendation,
        contractType,
        duration,
        strength: finalScore / 100,
    };
};

/**
 * Get anomaly alerts based on streaks and distribution
 * @param scan - AI digit scan data
 * @returns Array of anomaly alerts
 */
export const getAnomalyAlerts = (scan: TAIDigitScan): string[] => {
    const alerts: string[] = [];

    const evenExhaustion = calculateStreakExhaustion(scan.even_streak, scan.evenProbability);
    const oddExhaustion = calculateStreakExhaustion(scan.odd_streak, scan.oddProbability);
    const overExhaustion = calculateStreakExhaustion(scan.over_streak, scan.overProbability);
    const underExhaustion = calculateStreakExhaustion(scan.under_streak, scan.underProbability);

    if (scan.even_streak >= 5) {
        alerts.push(
            `EVEN Streak: ${scan.even_streak} Ticks — ${evenExhaustion.exhaustionProbability.toFixed(1)}% Exhaustion Probability`
        );
    }

    if (scan.odd_streak >= 5) {
        alerts.push(
            `ODD Streak: ${scan.odd_streak} Ticks — ${oddExhaustion.exhaustionProbability.toFixed(1)}% Exhaustion Probability`
        );
    }

    if (scan.over_streak >= 5) {
        alerts.push(
            `OVER 4 Streak: ${scan.over_streak} Ticks — ${overExhaustion.exhaustionProbability.toFixed(1)}% Exhaustion Probability`
        );
    }

    if (scan.under_streak >= 5) {
        alerts.push(
            `UNDER 5 Streak: ${scan.under_streak} Ticks — ${underExhaustion.exhaustionProbability.toFixed(1)}% Exhaustion Probability`
        );
    }

    if (scan.cold_digits.length > 0) {
        alerts.push(
            `Cold Digits (${scan.cold_digits.length}): ${scan.cold_digits.join(', ')} - Not seen in last 30 ticks`
        );
    }

    // Check for significant Z-score deviations
    scan.z_scores.forEach((zScore, digit) => {
        if (Math.abs(zScore) > 2) {
            alerts.push(
                `Digit ${digit} ${zScore > 0 ? 'OVER' : 'UNDER'}-represented (${Math.abs(zScore).toFixed(1)}σ deviation)`
            );
        }
    });

    return alerts;
};
