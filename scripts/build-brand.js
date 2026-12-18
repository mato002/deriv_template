#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const profile = process.argv[2];
const profilePath = path.resolve(__dirname, `../brands/${profile}.json`);

if (!profile || !/^[a-z0-9-]+$/.test(profile) || !fs.existsSync(profilePath)) {
    console.error('Choose a profile: arrow-trader or matech-traders');
    process.exit(1);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const env = {
    ...process.env,
    BRAND_PROFILE: profile,
    BRAND_OUTPUT_DIR: path.resolve(__dirname, `../packages/core/dist/${profile}`),
};
const colors = spawnSync(process.execPath, [path.resolve(__dirname, 'generate-colors.js')], {
    cwd: path.resolve(__dirname, '..'),
    env,
    stdio: 'inherit',
});
if (colors.error) throw colors.error;
if (colors.status !== 0) process.exit(colors.status ?? 1);

const result = spawnSync(npm, ['run', 'build:all'], {
    cwd: path.resolve(__dirname, '..'),
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
