#!/usr/bin/env node
/**
 * Generates favicon and PWA icon PNGs from assets/brand/platform-logo.svg
 * Run: node scripts/generate-favicons.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SVG_PATH = path.join(ROOT, 'assets/brand/platform-logo.svg');

const FAVICON_SIZES = [16, 32, 96, 160, 192];
const APPLE_SIZES = [57, 60, 72, 76, 114, 120, 144, 152, 180];
const PWA_SIZES = [72, 96, 144, 192, 256, 384, 512];

function loadSharp() {
    try {
        // eslint-disable-next-line global-require, import/no-extraneous-dependencies
        return require('sharp');
    } catch {
        console.error('Installing sharp for favicon generation...');
        execSync('npm install sharp --no-save', {
            cwd: ROOT,
            stdio: 'inherit',
        });
        // eslint-disable-next-line global-require, import/no-extraneous-dependencies
        return require('sharp');
    }
}

async function writeIcons(sharp, svg, sizes, outputDir, filename) {
    await Promise.all(
        sizes.map(async size => {
            const out = path.join(outputDir, filename(size));
            await sharp(svg).resize(size, size).png().toFile(out);
            console.log(`✅ ${path.relative(ROOT, out)}`);
        })
    );
}

async function main() {
    const sharp = loadSharp();
    const svg = fs.readFileSync(SVG_PATH);
    const faviconDir = path.join(ROOT, 'packages/core/src/public/images/favicons');
    const pwaDir = path.join(ROOT, 'packages/core/src/public/images/common/logos/platform_logos');

    fs.mkdirSync(faviconDir, { recursive: true });
    fs.mkdirSync(pwaDir, { recursive: true });

    await writeIcons(sharp, svg, FAVICON_SIZES, faviconDir, size => `favicon-${size}.png`);
    await writeIcons(sharp, svg, APPLE_SIZES, faviconDir, size => `apple-touch-icon-${size}.png`);
    await writeIcons(sharp, svg, PWA_SIZES, pwaDir, size => `ic_platform_deriv_${size}x${size}.png`);

    const ico32 = await sharp(svg).resize(32, 32).png().toBuffer();
    const faviconPath = path.join(faviconDir, 'favicon.ico');
    fs.writeFileSync(faviconPath, ico32);
    fs.copyFileSync(faviconPath, path.join(ROOT, 'packages/core/src/public/images/favicons/favicon.ico'));
    console.log('✅ favicon.ico');

    console.log('🎉 Favicon generation completed.');
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
