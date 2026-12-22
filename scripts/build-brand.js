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

// npm exposes the active CLI path to lifecycle scripts. Hosted runners install
// npm outside the Node executable directory, so prefer that path and only use
// the standard Windows install location as a local fallback.
const npmCli =
    process.env.npm_execpath || path.resolve(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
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
        shell: false,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
};

const runNpm = (args, cwd = rootDir) => run(process.execPath, [npmCli, ...args], cwd);
const runWorkspaceBuild = workspace => runNpm(['run', 'build', `--workspace=@deriv/${workspace}`]);

const buildOfficialBot = () => {
    const officialBotDir = path.resolve(rootDir, 'packages/bot/official');
    const officialBotBin = path.join(
        officialBotDir,
        'node_modules',
        '.bin',
        process.platform === 'win32' ? 'rsbuild.cmd' : 'rsbuild'
    );
    if (!fs.existsSync(officialBotBin)) runNpm(['ci'], officialBotDir);
    runNpm(['run', 'build'], officialBotDir);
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
