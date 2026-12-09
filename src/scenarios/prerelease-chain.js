// Advanced: one pipeline starts another. Parameters, wait/propagate and parameter contracts between jobs.

const B = { snapshot: 'Push to main (Snapshot)', pre: 'Manual: PreRelease', preFails: 'PreRelease, staging deploy fails' };

const deployStaging = `// deploy-staging: a separate pipeline job owned by the platform team (read-only here).
pipeline {
    agent any
    parameters {
        string(name: 'VERSION', defaultValue: '', description: 'Image tag to deploy')
        choice(name: 'TARGET', choices: ['staging', 'staging-eu'], description: 'Where to deploy')
    }
    stages {
        stage('Validate') {
            steps {
                script {
                    if (!params.VERSION) {
                        error 'VERSION is required'
                    }
                }
            }
        }
        stage('Deploy') {
            steps {
                sh "helm upgrade --install game-api charts/game-api -n \${params.TARGET} --set image.tag=\${params.VERSION}"
            }
        }
    }
}
`;

const staging = (ctx, b) => ctx.downstream(b).filter((x) => x.via?.job?.replace(/^\/+/, '') === 'deploy-staging');

export default {
  id: 'prerelease-chain',
  title: 'Orbital Games: the release candidate that never reached staging',
  tagline: 'Pre-release builds start the staging deploy job, but it deploys nothing, and nobody notices when it fails.',
  industry: 'Games',
  difficulty: 'advanced',
  estMinutes: 30,
  accent: '#c084fc',
  concepts: ['build-step', 'parameters', 'when-expression', 'env-vars'],
  story: 'Orbital Games ships its matchmaking API through two jobs. The `game-api` multibranch pipeline builds and tests; for a pre-release it should hand the release candidate to `deploy-staging`, a separate job the platform team owns. Today the hand-off is broken in three ways: it starts the staging deploy for every build, including ordinary snapshots; it passes the version under a parameter name deploy-staging doesn\'t have, so the deploy fails validation; and it doesn\'t wait, so the pre-release shows green while staging never got the new version. QA tested last week\'s build for two days.',
  facts: [
    { label: 'Main job', value: 'game-api (multibranch), BUILD_TYPE = Snapshot | PreRelease | Release' },
    { label: 'Downstream job', value: 'deploy-staging (see its tab): VERSION, TARGET' },
    { label: 'Release candidate version', value: '1.4.0-rc.<BUILD_NUMBER>' },
    { label: 'Who starts PreRelease builds', value: 'A release manager, with Build with Parameters' },
  ],
  goals: [
    'A PreRelease build starts deploy-staging with VERSION set to the release candidate version',
    'Snapshot builds do not start deploy-staging',
    'If the staging deploy fails, the PreRelease build fails too',
  ],
  constraints: ['deploy-staging is owned by another team: change only the game-api Jenkinsfile', 'Keep the stage names'],
  hints: [
    'Open the deploy-staging tab: its parameters { } block is the contract. A parameter it doesn\'t declare is dropped by Jenkins.',
    'Gate the stage that starts the deploy: `when { expression { params.BUILD_TYPE == \'PreRelease\' } }`.',
    '`build job: \'deploy-staging\', wait: false` returns at once. With `wait: true` (the default) the step waits, and a failed downstream build fails the step.',
    'Pass the version as `string(name: \'VERSION\', value: env.RC_VERSION)` in `parameters: [...]`.',
  ],
  jobs: [{ name: 'deploy-staging', source: deployStaging }],
  test: {
    project: 'game-api',
    contexts: [
      { name: B.snapshot, note: 'A merge to main: BUILD_TYPE has its default, Snapshot', kind: 'branch', branch: 'main', changedFiles: ['src/Matchmaker.kt'] },
      { name: B.pre, note: 'A release manager starts a PreRelease build', kind: 'branch', branch: 'main', cause: 'user', user: 'maya', params: { BUILD_TYPE: 'PreRelease' } },
      { name: B.preFails, note: 'The same, but helm fails in deploy-staging', kind: 'branch', branch: 'main', cause: 'user', user: 'maya', params: { BUILD_TYPE: 'PreRelease' }, mocks: [{ match: 'helm upgrade', exitCode: 1, stdout: 'Error: UPGRADE FAILED: timed out waiting for the condition' }] },
    ],
  },
  checks: [
    {
      id: 'pre-starts', title: 'A PreRelease build starts deploy-staging', category: 'core',
      why: 'The hand-off is the whole point of a pre-release: QA tests what is on staging.',
      hint: 'Call `build job: \'deploy-staging\'` from the Staging stage.', concepts: ['build-step'],
      test: (ctx) => ({ pass: staging(ctx, B.pre).length > 0, detail: staging(ctx, B.pre).length ? 'deploy-staging was started.' : 'deploy-staging was not started by the PreRelease build.' }),
    },
    {
      id: 'version', title: 'deploy-staging gets the release candidate version', category: 'core',
      why: 'Without VERSION the downstream job fails its own validation, or worse, deploys whatever tag it defaults to.',
      hint: 'Pass `string(name: \'VERSION\', value: env.RC_VERSION)`: the name must match deploy-staging\'s parameter.', concepts: ['parameters', 'build-step'],
      test: (ctx) => {
        const d = staging(ctx, B.pre)[0];
        const v = d?.run?.params?.VERSION;
        return { pass: !!d && /^1\.4\.0-rc\.\d+$/.test(v || '') && d.run.result === 'SUCCESS', detail: d ? `deploy-staging #${d.run.number}: VERSION=${v || '(empty)'}, ${d.run.result}.` : 'deploy-staging did not run.' };
      },
    },
    {
      id: 'snapshot-skips', title: 'Snapshot builds do not deploy to staging', category: 'core',
      why: 'Every merge to main overwriting staging means QA tests a moving target.',
      hint: 'Give the Staging stage `when { expression { params.BUILD_TYPE == \'PreRelease\' } }`.', concepts: ['when-expression', 'parameters'],
      test: (ctx) => ({ pass: !staging(ctx, B.snapshot).length, detail: staging(ctx, B.snapshot).length ? 'The snapshot build started deploy-staging.' : 'Snapshot builds leave staging alone.' }),
    },
    {
      id: 'propagates', title: 'A failed staging deploy fails the PreRelease build', category: 'core',
      why: 'A green pre-release with a failed deploy is how QA ended up testing last week\'s build.',
      hint: 'Wait for the downstream build: remove `wait: false` (and don\'t set `propagate: false`).', concepts: ['build-step'],
      test: (ctx) => ({ pass: ctx.result(B.preFails) === 'FAILURE', detail: `${B.preFails}: ${ctx.result(B.preFails)}.` }),
    },
    {
      id: 'declared-params', title: 'Only parameters deploy-staging declares are passed', category: 'antipattern',
      why: 'Jenkins silently drops a parameter the job doesn\'t declare. It looks like it was passed, but the downstream build never sees it.',
      hint: 'Use the names from deploy-staging\'s parameters block: VERSION and TARGET.', concepts: ['parameters'],
      test: (ctx) => {
        const w = [B.pre, B.snapshot].flatMap((b) => ctx.warned(b, /is not defined by job/));
        return { pass: !w.length, detail: w.length ? w[0].message : 'Every passed parameter is declared.' };
      },
    },
    {
      id: 'visible', title: 'The Staging stage is skipped, not emptied, on snapshots', category: 'bonus',
      why: 'A `when` makes the stage show as skipped, with the reason, instead of a green stage that did nothing.',
      hint: 'Use `when { expression { ... } }` rather than an if in a script block.', concepts: ['when-expression'],
      test: (ctx) => ctx.status(B.snapshot, 'Staging') === 'skipped',
    },
  ],
  starter: `// game-api: builds, tests, and hands pre-releases to the deploy-staging job.
pipeline {
    agent any

    parameters {
        choice(name: 'BUILD_TYPE', choices: ['Snapshot', 'PreRelease', 'Release'], description: 'What kind of build this is')
    }

    environment {
        RC_VERSION = "1.4.0-rc.\${env.BUILD_NUMBER}"
    }

    stages {
        stage('Build') {
            steps {
                sh './gradlew build'
                sh "docker build -t registry.orbital.games/game-api:\${RC_VERSION} ."
            }
        }
        stage('Staging') {
            steps {
                build job: 'deploy-staging', wait: false, parameters: [
                    string(name: 'IMAGE_TAG', value: env.RC_VERSION)
                ]
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      'The Staging stage runs only for pre-releases: `when { expression { params.BUILD_TYPE == \'PreRelease\' } }`.',
      'The version goes to `VERSION`, the name deploy-staging declares. IMAGE_TAG was silently dropped by Jenkins.',
      'The build step waits (the default): deploy-staging\'s result becomes the step\'s result, so a failed helm upgrade fails the pre-release.',
      'TARGET is passed explicitly, with a value deploy-staging\'s choice allows.',
    ],
    source: `// game-api: builds, tests, and hands pre-releases to the deploy-staging job.
pipeline {
    agent any

    parameters {
        choice(name: 'BUILD_TYPE', choices: ['Snapshot', 'PreRelease', 'Release'], description: 'What kind of build this is')
    }

    environment {
        RC_VERSION = "1.4.0-rc.\${env.BUILD_NUMBER}"
    }

    stages {
        stage('Build') {
            steps {
                sh './gradlew build'
                sh "docker build -t registry.orbital.games/game-api:\${RC_VERSION} ."
            }
        }
        stage('Staging') {
            when { expression { params.BUILD_TYPE == 'PreRelease' } }
            steps {
                build job: 'deploy-staging', parameters: [
                    string(name: 'VERSION', value: env.RC_VERSION),
                    string(name: 'TARGET', value: 'staging')
                ]
            }
        }
    }
}
`,
  },
};
