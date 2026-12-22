#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const profile = process.argv[2];
const target = process.argv[3] || 'all';
const profilePath = path.resolve(__dirname, `../brands/${profile}.json`);
const targets = ['all', 'components', 'reports', 'trader', 'bot', 'core'];

if (!profile || !/^[a-z0-9-]+$/.test(profile) || !fs.existsSync(profilePath)) {
    console.error('Choose a profile: arrow-trader or matech-traders');
    process.exit(1);
}
if (!targets.includes(target)) {
    console.error(`Choose a build target: ${targets.join(', ')}`);
    process.exit(1);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const env = {
    ...process.env,
    BRAND_PROFILE: profile,
    BRAND_OUTPUT_DIR: path.resolve(__dirname, `../packages/core/dist/${profile}`),
};
const rootDir = path.resolve(__dirname, '..');
const run = (command, args, cwd = rootDir) => {
    const result = spawnSync(command, args, {
        cwd,
        env,
        stdio: 'inherit',
        shell: process.platform === 'win32',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
};

const runWorkspaceBuild = workspace => run(npm, ['run', 'build', `--workspace=@deriv/${workspace}`]);

const buildOfficialBot = () => {
    const officialBotDir = path.resolve(rootDir, 'packages/bot/official');
    const officialBotBin = path.join(
        officialBotDir,
        'node_modules',
        '.bin',
        process.platform === 'win32' ? 'rsbuild.cmd' : 'rsbuild'
    );
    if (!fs.existsSync(officialBotBin)) run(npm, ['ci'], officialBotDir);
    run(npm, ['run', 'build'], officialBotDir);
};

if (target === 'all' || target === 'bot') buildOfficialBot();

run(process.execPath, [path.resolve(__dirname, 'generate-colors.js')]);

if (target === 'all') {
    for (const workspace of ['components', 'reports', 'trader', 'bot', 'core']) runWorkspaceBuild(workspace);
} else {
    if (target !== 'core') runWorkspaceBuild(target);
    // Core packages the selected workspace artifacts and the brand-specific app shell.
    runWorkspaceBuild('core');
}
