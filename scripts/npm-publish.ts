import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const packagesPath = resolve(process.env.PUBLISH_DIST_DIR ?? resolve(__dirname, '../dist'));
const { repository } = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8'));
const args = process.argv.slice(2);
const publishArgs = ['publish', '--access=public'];
// CI supplies the setup-node npm CLI. Under pnpm, npm's exec path points to pnpm.cjs, so only honor PUBLISH_NPM_CLI and fall back to the global npm CLI.
const npmCli = process.env.PUBLISH_NPM_CLI;
if (args.includes('--next')) {
    publishArgs.push('--tag', 'next');
}

async function publish() {
    const packages = readdirSync(packagesPath, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    if (packages.length === 0) {
        throw new Error(`No packages to publish in ${packagesPath}`);
    }

    for (const pkg of packages) {
        const cwd = resolve(packagesPath, pkg.name);
        const manifestPath = resolve(cwd, 'package.json');
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        const version = `${manifest.name}@${manifest.version}`;
        if (args.includes('--resume')) {
            const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(manifest.name)}/${manifest.version}`);
            if (response.ok) {
                console.log(`${version} already published.`);
                continue;
            }
            if (response.status !== 404) {
                throw new Error(`Could not check ${version} on npm: HTTP ${response.status}`);
            }
        }

        if (!manifest.repository) {
            manifest.repository = repository;
            writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
        }

        console.log(`${version} publishing ...`);
        const result = npmCli
            ? spawnSync(process.execPath, [npmCli, ...publishArgs], { cwd, stdio: 'inherit' })
            : spawnSync('npm', publishArgs, { cwd, stdio: 'inherit' });
        if (result.error) {
            throw result.error;
        }
        if (result.status !== 0) {
            throw new Error(`Publishing ${version} failed: ${result.signal ?? `exit code ${result.status}`}`);
        }
        console.log(`${version} published.`);
    }
}

publish().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
