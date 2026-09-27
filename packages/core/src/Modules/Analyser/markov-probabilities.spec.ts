/**
 * Unit tests for Markov Chain probability calculations
 */

import { buildMarkovMatrix, getTopPredictions, getCategoryProbability, TMarkovMatrix } from './markov-probabilities';

describe('Markov Probabilities', () => {
    describe('buildMarkovMatrix', () => {
        it('should handle empty array', () => {
            const result = buildMarkovMatrix([]);
            expect(result.transitions).toEqual([]);
            expect(result.evenAfterDigit).toEqual({});
            expect(result.oddAfterDigit).toEqual({});
        });

        it('should handle single digit', () => {
            const result = buildMarkovMatrix([5]);
            expect(result.transitions).toEqual([]);
        });

        it('should build transition matrix correctly', () => {
            const digits = [1, 2, 1, 2, 1, 2]; // 1->2, 2->1 pattern
            const result = buildMarkovMatrix(digits);

            expect(result.transitions).toHaveLength(2);

            const oneToTwo = result.transitions.find(t => t.from === 1 && t.to === 2);
            const twoToOne = result.transitions.find(t => t.from === 2 && t.to === 1);

            expect(oneToTwo?.count).toBe(3);
            expect(twoToOne?.count).toBe(2);
            expect(oneToTwo?.probability).toBe(1);
            expect(twoToOne?.probability).toBe(1);
        });

        it('should calculate conditional probabilities correctly', () => {
            const digits = [0, 1, 0, 2, 0, 3, 0, 4]; // 0 always followed by odd
            const result = buildMarkovMatrix(digits);

            expect(result.evenAfterDigit[0]).toBe(0); // 0 never followed by even
            expect(result.oddAfterDigit[0]).toBe(1); // 0 always followed by odd
        });

        it('should calculate over/under probabilities correctly', () => {
            const digits = [5, 6, 5, 7, 5, 8]; // 5 always followed by over
            const result = buildMarkovMatrix(digits);

            expect(result.overAfterDigit[5]).toBe(1);
            expect(result.underAfterDigit[5]).toBe(0);
        });
    });

    describe('getTopPredictions', () => {
        it('should return uniform predictions when no data', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: {},
                underAfterDigit: {},
            };

            const result = getTopPredictions(5, matrix);
            expect(result).toHaveLength(3);
            expect(result[0].probability).toBe(0.1);
        });

        it('should return top predictions based on probability', () => {
            const matrix: TMarkovMatrix = {
                transitions: [
                    { from: 5, to: 1, count: 10, probability: 0.5 },
                    { from: 5, to: 2, count: 6, probability: 0.3 },
                    { from: 5, to: 3, count: 4, probability: 0.2 },
                ],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: {},
                underAfterDigit: {},
            };

            const result = getTopPredictions(5, matrix);
            expect(result).toHaveLength(3);
            expect(result[0].digit).toBe(1);
            expect(result[0].probability).toBe(0.5);
            expect(result[1].digit).toBe(2);
            expect(result[2].digit).toBe(3);
        });

        it('should assign confidence levels correctly', () => {
            const matrix: TMarkovMatrix = {
                transitions: [
                    { from: 5, to: 1, count: 20, probability: 0.2 },
                    { from: 5, to: 2, count: 10, probability: 0.1 },
                    { from: 5, to: 3, count: 5, probability: 0.05 },
                ],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: {},
                underAfterDigit: {},
            };

            const result = getTopPredictions(5, matrix);
            expect(result[0].confidence).toBe('high');
            expect(result[1].confidence).toBe('medium');
            expect(result[2].confidence).toBe('low');
        });
    });

    describe('getCategoryProbability', () => {
        it('should return default 0.5 when no data', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: {},
                underAfterDigit: {},
            };

            expect(getCategoryProbability(5, matrix, 'even')).toBe(0.5);
        });

        it('should return correct even probability', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: { 5: 0.8 },
                oddAfterDigit: { 5: 0.2 },
                overAfterDigit: {},
                underAfterDigit: {},
            };

            expect(getCategoryProbability(5, matrix, 'even')).toBe(0.8);
        });

        it('should return correct odd probability', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: { 5: 0.3 },
                oddAfterDigit: { 5: 0.7 },
                overAfterDigit: {},
                underAfterDigit: {},
            };

            expect(getCategoryProbability(5, matrix, 'odd')).toBe(0.7);
        });

        it('should return correct over probability', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: { 5: 0.6 },
                underAfterDigit: { 5: 0.4 },
            };

            expect(getCategoryProbability(5, matrix, 'over')).toBe(0.6);
        });

        it('should return correct under probability', () => {
            const matrix: TMarkovMatrix = {
                transitions: [],
                evenAfterDigit: {},
                oddAfterDigit: {},
                overAfterDigit: { 5: 0.4 },
                underAfterDigit: { 5: 0.6 },
            };

            expect(getCategoryProbability(5, matrix, 'under')).toBe(0.6);
        });
    });
});
