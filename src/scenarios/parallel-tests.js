// Intermediate: parallel stages, failFast and stash. Three test suites run one after the other.

const B = { green: 'Push to main', uiFails: 'UI tests fail after 3 minutes' };
const MIN = 60;
// how long each suite takes in this scenario's builds (set with mock rules)
const SUITES = [
  { stage: 'Unit tests', cmd: './gradlew test', match: 'gradlew test', secs: 8 * MIN },
  { stage: 'Integration tests', cmd: './gradlew integrationTest', match: 'integrationTest', secs: 12 * MIN },
  { stage: 'UI tests', cmd: './gradlew uiTest', match: 'uiTest', secs: 18 * MIN },
];
const timing = SUITES.map((s) => ({ match: s.match, exitCode: 0, duration: s.secs }));

export default {
  id: 'parallel-tests',
  title: 'Kitebank: 40 minutes to find a typo',
  tagline: 'Unit, integration and UI tests run one after another: every build takes 40 minutes, and a broken login page is reported after 23.',
  industry: 'Banking & Fintech',
  difficulty: 'intermediate',
  estMinutes: 25,
  accent: '#22d3ee',
  concepts: ['parallel', 'fail-fast', 'stash', 'declarative'],
  story: 'Kitebank\'s mobile-banking backend has three test suites: unit tests (8 minutes), integration tests (12 minutes) and UI tests against a headless browser (18 minutes). They run one after another, so every build takes about 40 minutes, and developers stack up several changes per push to avoid the wait. The suites don\'t depend on each other. The agents have spare capacity. Make the feedback fast, and make a failure stop the build as soon as it is known.',
  facts: [
    { label: 'Unit tests', value: '8 min' },
    { label: 'Integration tests', value: '12 min' },
    { label: 'UI tests', value: '18 min' },
    { label: 'Build', value: '~1 min, produces build/libs/*.jar' },
  ],
  goals: [
    'A green build takes under 25 minutes',
    'All three suites still run on every build',
    'When one suite fails, the others are stopped and the build fails within 10 minutes',
  ],
  constraints: ['Build the app once, not once per suite', 'Keep the stage names'],
  hints: [
    'Stages inside `parallel { }` run at the same time: the group takes as long as its slowest stage.',
    'Put the three test stages in a `stage(\'Tests\') { parallel { ... } }`.',
    '`failFast true` on that stage (or `options { parallelsAlwaysFailFast() }`) aborts the other branches when one fails.',
    'Parallel branches may run on different agents: `stash` the build output once and `unstash` it in each branch instead of building again.',
  ],
  test: {
    project: 'mobile-api',
    contexts: [
      { name: B.green, note: 'All suites pass', kind: 'branch', branch: 'main', mocks: timing },
      { name: B.uiFails, note: 'A broken login page: the UI tests fail after 3 minutes', kind: 'branch', branch: 'main', mocks: [{ match: 'uiTest', exitCode: 1, duration: 3 * MIN, stdout: 'LoginPageTest > signs in with a passkey FAILED' }, ...timing] },
    ],
  },
  checks: [
    {
      id: 'fast', title: 'A green build takes under 25 minutes', category: 'core',
      why: 'At 40 minutes, people batch changes and stop waiting for CI before merging.',
      hint: 'Run the three suites in parallel: the slowest one (18 min) sets the time.', concepts: ['parallel'],
      test: (ctx) => { const d = ctx.duration(B.green); return { pass: d < 25 * MIN && ctx.result(B.green) === 'SUCCESS', detail: `Green build: ${ctx.fmtDur(d)}, ${ctx.result(B.green)}.` }; },
    },
    {
      id: 'all-suites', title: 'All three suites run on every green build', category: 'core',
      why: 'Faster must not mean fewer tests.',
      hint: 'Keep a stage for each suite.',
      test: (ctx) => {
        const missing = SUITES.filter((s) => !ctx.ranCommand(B.green, new RegExp(s.match)).length).map((s) => s.stage);
        return { pass: !missing.length, detail: missing.length ? `Did not run: ${missing.join(', ')}.` : 'All three suites ran.' };
      },
    },
    {
      id: 'fails', title: 'A failing suite fails the build', category: 'core',
      why: 'The typo has to turn the build red.',
      hint: 'Don\'t catch the failure: let the sh step fail.',
      test: (ctx) => ({ pass: ctx.result(B.uiFails) === 'FAILURE', detail: `${B.uiFails}: ${ctx.result(B.uiFails)}.` }),
    },
    {
      id: 'fail-fast', title: 'A failure stops the other suites within 10 minutes', category: 'core',
      why: 'Without failFast, a UI test that fails after 3 minutes is reported only when the 12-minute integration tests finish too. Run one after another, it is reported after 23 minutes.',
      hint: 'Add `failFast true` to the stage that holds the parallel branches.', concepts: ['fail-fast'],
      test: (ctx) => { const d = ctx.duration(B.uiFails); return { pass: d < 10 * MIN, detail: `${B.uiFails}: finished after ${ctx.fmtDur(d)}.` }; },
    },
    {
      id: 'build-once', title: 'The app is built once', category: 'antipattern',
      why: 'Building in every branch triples the build work and can test three slightly different artifacts.',
      hint: 'Keep one Build stage before the parallel tests; share its output with stash/unstash.', concepts: ['stash'],
      test: (ctx) => { const n = ctx.ranCommand(B.green, /gradlew assemble/).length; return { pass: n === 1, detail: `assemble ran ${n}×.` }; },
    },
    {
      id: 'unstash', title: 'Each suite uses the stashed build', category: 'bonus',
      why: 'On a fresh agent the workspace is empty: unstash brings the jar from the Build stage.',
      hint: 'Add `unstash \'app\'` as the first step of each test stage.', concepts: ['stash'],
      test: (ctx) => ctx.steps(B.green).filter((s) => s.name === 'unstash').length >= 3,
    },
  ],
  starter: `// Kitebank mobile-banking API
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
                stash name: 'app', includes: 'build/libs/*.jar'
            }
        }
${SUITES.map((s) => `        stage('${s.stage}') {
            steps {
                sh '${s.cmd}'
            }
        }`).join('\n')}
    }
}
`,
  reference: {
    walkthrough: [
      'The three suites are branches of one parallel stage, so a green build takes as long as the UI tests (18 min) plus the build.',
      '`failFast true` aborts the other branches as soon as one fails: a broken UI test is reported after about 3 minutes.',
      'Build runs once and stashes the jar. Each branch unstashes it, so a branch on another agent tests the same artifact.',
    ],
    source: `// Kitebank mobile-banking API
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
                stash name: 'app', includes: 'build/libs/*.jar'
            }
        }
        stage('Tests') {
            failFast true
            parallel {
${SUITES.map((s) => `                stage('${s.stage}') {
                    steps {
                        unstash 'app'
                        sh '${s.cmd}'
                    }
                }`).join('\n')}
            }
        }
    }
}
`,
  },
  alternatives: [
    { name: 'parallel without failFast is too slow to fail', pass: false, source: `pipeline {
    agent any
    stages {
        stage('Build') { steps { sh './gradlew assemble' } }
        stage('Tests') {
            parallel {
${SUITES.map((s) => `                stage('${s.stage}') { steps { sh '${s.cmd}' } }`).join('\n')}
            }
        }
    }
}` },
    { name: 'parallelsAlwaysFailFast() passes', pass: true, source: `pipeline {
    agent any
    options { parallelsAlwaysFailFast() }
    stages {
        stage('Build') { steps { sh './gradlew assemble' } }
        stage('Tests') {
            parallel {
${SUITES.map((s) => `                stage('${s.stage}') { steps { sh '${s.cmd}' } }`).join('\n')}
            }
        }
    }
}` },
  ],
};
