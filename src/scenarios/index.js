// Practice scenarios, in catalog order (roughly easiest first).
import prDeploys from './pr-deploys.js';
import releaseOnTag from './release-on-tag.js';
import leakySecrets from './leaky-secrets.js';
import flakyTests from './flaky-tests.js';
import hungBuilds from './hung-builds.js';
import monorepo from './monorepo.js';
import parallelTests from './parallel-tests.js';
import prereleaseChain from './prerelease-chain.js';

export const SCENARIOS = [prDeploys, releaseOnTag, leakySecrets, flakyTests, hungBuilds, monorepo, parallelTests, prereleaseChain];

export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
