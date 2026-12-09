// Beginner: tag builds. Releases are published from every main build, with a hard-coded version.

const B = { main: 'Push to main', tag: 'Tag v2.4.0', nightly: 'Tag nightly-20261123', pr: 'Pull request #7' };

const releaseVersion = (ctx) => {
  const cmds = ctx.ranCommand(B.tag, /npm\s+(version|publish)/, 'Release').map((s) => s.command || s.label);
  return cmds.join('\n');
};

export default {
  id: 'release-on-tag',
  title: 'Quill: releases that nobody tagged',
  tagline: 'Every merge to main publishes "2.3.0" to npm again. Releases should come from version tags, and only from those.',
  industry: 'SaaS · developer tools',
  difficulty: 'beginner',
  estMinutes: 12,
  accent: '#a78bfa',
  concepts: ['when-tag', 'when-branch', 'env-vars', 'multibranch'],
  story: 'Quill makes a Markdown editor SDK, published to npm as `@quill/sdk`. The Jenkinsfile publishes a release from every build of `main`, with the version written into the Jenkinsfile by hand, so last week three different builds all tried to publish 2.3.0. The team now tags releases in git (`v2.4.0`), and the multibranch job builds every tag. They also tag nightly builds (`nightly-20261123`), which must never become a release. Main should still publish a snapshot under the `next` dist-tag for early adopters.',
  facts: [
    { label: 'Package', value: '@quill/sdk on npm' },
    { label: 'Release tags', value: 'v<major>.<minor>.<patch>, e.g. v2.4.0' },
    { label: 'Other tags', value: 'nightly-<date>: never released' },
    { label: 'On a tag build', value: 'BRANCH_NAME and TAG_NAME are the tag name' },
  ],
  goals: [
    'A v* tag publishes a release whose version comes from the tag (v2.4.0 → 2.4.0)',
    'Pushes to main publish a snapshot with `--tag next`, never a release',
    'Nightly tags and pull requests publish nothing',
  ],
  constraints: ['Keep the stage names Build, Publish snapshot and Release', 'No version numbers written into the Jenkinsfile'],
  hints: [
    'A stage can run only for tag builds: `when { buildingTag() }`. But that also matches the nightly tags.',
    '`when { tag \'v*\' }` matches only tags that start with v (it is a glob pattern by default).',
    'On a tag build, `env.TAG_NAME` is the tag. `env.TAG_NAME.substring(1)` drops the leading v.',
    'The snapshot stage needs its own condition: `when { branch \'main\' }`.',
  ],
  test: {
    project: 'quill-sdk',
    contexts: [
      { name: B.main, note: 'A merge lands on main', kind: 'branch', branch: 'main', changedFiles: ['src/editor.ts'] },
      { name: B.tag, note: 'A release tag is pushed', kind: 'tag', tag: 'v2.4.0' },
      { name: B.nightly, note: 'The nightly job tags main', kind: 'tag', tag: 'nightly-20261123' },
      { name: B.pr, note: 'A pull request into main', kind: 'pr', pr: { id: 7, target: 'main', source: 'fix/paste' } },
    ],
  },
  checks: [
    {
      id: 'tag-releases', title: 'A v* tag publishes a release', category: 'core',
      why: 'Tags are how the team decides what a release is. The tag build is the one that should publish.',
      hint: 'Give the Release stage `when { tag \'v*\' }`.', concepts: ['when-tag'],
      test: (ctx) => ({ pass: ctx.ran(B.tag, 'Release') && ctx.result(B.tag) === 'SUCCESS', detail: `Release on tag v2.4.0: ${ctx.status(B.tag, 'Release')}.` }),
    },
    {
      id: 'version-from-tag', title: 'The release version comes from the tag', category: 'core',
      why: 'A version written into the Jenkinsfile is wrong for every release but one, and npm refuses to publish the same version twice.',
      hint: 'Use `env.TAG_NAME` (without the leading v) in the npm version command.', concepts: ['env-vars'],
      test: (ctx) => {
        const cmds = releaseVersion(ctx);
        const fromTag = /2\.4\.0/.test(cmds) || /TAG_NAME/.test(ctx.stageCode('Release'));
        return { pass: ctx.ran(B.tag, 'Release') && fromTag, detail: cmds ? `Release ran: ${cmds.split('\n')[0]}` : 'The Release stage did not run an npm version or publish command on the tag build.' };
      },
    },
    {
      id: 'nightly-skips', title: 'Nightly tags are not released', category: 'core',
      why: 'buildingTag() is true for every tag, including nightly-20261123, which would publish an untested nightly as a release.',
      hint: 'Match the tag pattern, not just "is a tag": `tag \'v*\'`.', concepts: ['when-tag'],
      test: (ctx) => ({ pass: !ctx.ran(B.nightly, 'Release'), detail: `Release on the nightly tag: ${ctx.status(B.nightly, 'Release')}.` }),
    },
    {
      id: 'main-no-release', title: 'Main publishes a snapshot, not a release', category: 'core',
      why: 'Main changes many times a day; only a tag is a release.',
      hint: 'Release only on tags, and give "Publish snapshot" `when { branch \'main\' }`.', concepts: ['when-branch'],
      test: (ctx) => {
        const ok = !ctx.ran(B.main, 'Release') && ctx.ran(B.main, 'Publish snapshot');
        return { pass: ok, detail: `On main: Release ${ctx.status(B.main, 'Release')}, Publish snapshot ${ctx.status(B.main, 'Publish snapshot')}.` };
      },
    },
    {
      id: 'others-publish-nothing', title: 'Tags and pull requests publish no snapshot', category: 'core',
      why: 'A snapshot from a PR would put unreviewed code on the `next` dist-tag; one from a tag build would duplicate the release.',
      hint: '`when { branch \'main\' }` on "Publish snapshot" covers PRs and tags.', concepts: ['when-branch'],
      test: (ctx) => {
        const bad = [B.pr, B.tag, B.nightly].filter((b) => ctx.ran(b, 'Publish snapshot') || (b === B.pr && ctx.ran(b, 'Release')));
        return { pass: !bad.length, detail: bad.length ? `Published from: ${bad.join(', ')}.` : 'Only main publishes a snapshot.' };
      },
    },
    {
      id: 'no-hardcoded-version', title: 'No version number in the Jenkinsfile', category: 'antipattern',
      why: 'A hard-coded version is stale after the next release, and someone has to remember to change it.',
      hint: 'Derive the version from TAG_NAME instead of writing 2.3.0 or 2.4.0 into the file.',
      test: (ctx) => !/\b\d+\.\d+\.\d+\b/.test(ctx.code),
    },
    {
      id: 'still-builds', title: 'Every build still runs Build', category: 'bonus',
      why: 'PRs and tags should still be built, so a broken tag is caught before anyone installs it.',
      hint: 'Leave the Build stage without a condition.',
      test: (ctx) => Object.values(B).every((b) => ctx.ran(b, 'Build')),
    },
  ],
  starter: `// Quill SDK: a multibranch pipeline that builds main, PRs and tags.
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh 'npm ci'
                sh 'npm run build'
            }
        }
        stage('Publish snapshot') {
            steps {
                sh 'npm publish --tag next'
            }
        }
        stage('Release') {
            steps {
                sh 'npm version --no-git-tag-version 2.3.0'
                sh 'npm publish'
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      '"Publish snapshot" runs only on main: `when { branch \'main\' }`. PRs and tags skip it.',
      'Release runs only for tags that start with v: `when { tag \'v*\' }`. A nightly tag doesn\'t match.',
      'The version comes from the tag: `env.TAG_NAME.substring(1)` turns v2.4.0 into 2.4.0, so nothing is hard-coded.',
    ],
    source: `// Quill SDK: a multibranch pipeline that builds main, PRs and tags.
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh 'npm ci'
                sh 'npm run build'
            }
        }
        stage('Publish snapshot') {
            when { branch 'main' }
            steps {
                sh 'npm publish --tag next'
            }
        }
        stage('Release') {
            when { tag 'v*' }
            steps {
                sh "npm version --no-git-tag-version \${env.TAG_NAME.substring(1)}"
                sh 'npm publish'
            }
        }
    }
}
`,
  },
  alternatives: [
    { name: 'buildingTag() also releases the nightly tag', pass: false, source: `pipeline {
    agent any
    stages {
        stage('Build') { steps { sh 'npm ci' } }
        stage('Publish snapshot') {
            when { branch 'main' }
            steps { sh 'npm publish --tag next' }
        }
        stage('Release') {
            when { buildingTag() }
            steps { sh "npm version --no-git-tag-version \${env.TAG_NAME.substring(1)}"; sh 'npm publish' }
        }
    }
}` },
  ],
};
