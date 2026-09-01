import { analyseDigits, lastDigitFromQuote, pct } from '../digit-scan';

describe('digit-scan', () => {
    it('reads the last digit from a quote', () => {
        expect(lastDigitFromQuote(1234.567)).toBe(7);
        expect(lastDigitFromQuote(100)).toBe(0);
    });

    it('counts even/odd, over/under and hottest digit', () => {
        const scan = analyseDigits([1.2, 3.4, 5.6, 7.8, 9], 4, 2);

        expect(scan.sample_size).toBe(5);
        expect(scan.latest).toBe(9);
        expect(scan.even).toBe(4);
        expect(scan.odd).toBe(1);
        expect(scan.over).toBe(3);
        expect(scan.under).toBe(1);
        expect(scan.hottest).toBe(9);
        expect(scan.matches).toBe(1);
        expect(pct(scan.odd, scan.sample_size)).toBe(20);
    });
});
