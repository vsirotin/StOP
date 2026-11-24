import { readFileSync } from 'fs';
import { join } from 'path';
import { LIB_VERSION, VERSION } from '../src';

const readJson = (file: string) => JSON.parse(readFileSync(join(__dirname, '..', file), 'utf8'));

describe('Version of the library', () => {
    const expected: string = readJson('package.json').version;

    it('VERSION and LIB_VERSION equal the version of package.json', () => {
        expect(VERSION).toBe(expected);
        expect(LIB_VERSION).toBe(expected);
    });

    it('version.json has the version of package.json', () => {
        expect(readJson('version.json').version).toBe(expected);
    });

    it('package-lock.json has the version of package.json', () => {
        const lock = readJson('package-lock.json');
        expect(lock.version).toBe(expected);
        expect(lock.packages[''].version).toBe(expected);
    });
});
