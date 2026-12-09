// Intermediate: retry, honest results and test reports. Integration tests flake, so someone made them never fail.

const B = { clean: 'Clean run', flaky: 'Database not ready (once)', broken: 'Real regression' };
const IT = 'integrationTest';

export default {
  id: 'flaky-tests',
  title: 'Medvia: the integration tests that never fail',
  tagline: 'Integration tests flaked, so someone made the stage ignore failures. Last week a real bug sailed through to production.',
  industry: 'Healthcare',
  difficulty: 'intermediate',
  estMinutes: 20,
  accent: '#34d399',
  concepts: ['retry', 'junit', 'post', 'catch-error'],
  story: 'Medvia\'s appointment service has integration tests that start a database container. About one build in ten, the database is not ready in time and the tests fail with "Connection refused". To stop the noise, someone wrapped the tests so a failure only prints a message. That worked until last Thursday, when a real regression in the booking API failed the same tests, the build stayed green, and the bug reached clinics. There are no test reports in Jenkins either, so nobody saw which test failed.',
  facts: [
    { label: 'Flaky failure', value: '"Connection refused: db:5432", ~1 in 10 builds' },
    { label: 'Flaky pattern', value: 'Passes when run again' },
    { label: 'Test reports', value: 'build/test-results/**/*.xml' },
    { label: 'Integration test time', value: '~6 minutes' },
  ],
  goals: [
    'A build whose integration tests fail once, then pass, is green',
    'A build whose integration tests keep failing is red',
    'Test reports are recorded in every build, including failing ones',
  ],
  constraints: ['Retry at most 3 times in all: each attempt costs 6 minutes', 'Keep the stage names'],
  hints: [
    '`retry(2) { ... }` runs a block again if it fails: 2 attempts in all. It can wrap just the integration tests.',
    'Let a failure fail. Running the tests with `returnStatus: true` and ignoring the code hides real bugs.',
    'Reports must be recorded even when tests fail: put `junit \'build/test-results/**/*.xml\'` in `post { always { ... } }`.',
  ],
  test: {
    project: 'appointments',
    contexts: [
      { name: B.clean, note: 'Everything passes first time', kind: 'branch', branch: 'main' },
      { name: B.flaky, note: 'The first integration run fails with "Connection refused", the second passes', kind: 'branch', branch: 'main', mocks: [{ match: IT, exitCode: 1, times: 1, stdout: 'BookingIT > books a slot FAILED\n    java.net.ConnectException: Connection refused: db:5432' }] },
      { name: B.broken, note: 'A real bug: the integration tests fail every time', kind: 'branch', branch: 'main', mocks: [{ match: IT, exitCode: 1, stdout: 'BookingIT > rejects double booking FAILED\n    expected: 409 but was: 201' }] },
    ],
  },
  checks: [
    {
      id: 'clean-green', title: 'A clean run is green', category: 'core',
      why: 'The baseline: nothing in the fix should break a good build.',
      hint: 'Keep Build, Unit tests and Integration tests running on every build.',
      test: (ctx) => ({ pass: ctx.result(B.clean) === 'SUCCESS' && ctx.ranCommand(B.clean, new RegExp(IT)).length > 0, detail: `Clean run: ${ctx.result(B.clean)}.` }),
    },
    {
      id: 'flaky-recovers', title: 'A one-off "Connection refused" is retried', category: 'core',
      why: 'The flake is infrastructure, not code: a second attempt passes. Failing the build for it teaches people to ignore red builds.',
      hint: 'Wrap the integration test command in `retry(2) { ... }`.', concepts: ['retry'],
      test: (ctx) => {
        const runs = ctx.ranCommand(B.flaky, new RegExp(IT)).length;
        return { pass: ctx.result(B.flaky) === 'SUCCESS' && runs >= 2, detail: `${B.flaky}: ${ctx.result(B.flaky)}, integration tests ran ${runs}×.` };
      },
    },
    {
      id: 'regression-fails', title: 'A real regression turns the build red', category: 'core',
      why: 'This is the bug that reached clinics. A test suite that cannot fail protects nothing.',
      hint: 'Don\'t ignore the exit code: no `returnStatus: true` you never check, no `catchError(buildResult: \'SUCCESS\')`.', concepts: ['catch-error'],
      test: (ctx) => ({ pass: ctx.result(B.broken) === 'FAILURE', detail: `${B.broken}: ${ctx.result(B.broken)}.` }),
    },
    {
      id: 'reports', title: 'Test reports are recorded, also when tests fail', category: 'core',
      why: 'The report is what tells you which test failed and since when. It matters most on red builds.',
      hint: 'Add `post { always { junit \'build/test-results/**/*.xml\' } }`.', concepts: ['junit', 'post'],
      test: (ctx) => {
        const missing = Object.values(B).filter((b) => !ctx.steps(b).some((s) => s.name === 'junit'));
        return { pass: !missing.length, detail: missing.length ? `No junit in: ${missing.join(', ')}.` : 'junit ran in every build.' };
      },
    },
    {
      id: 'retry-budget', title: 'Retries stay within 3 attempts', category: 'antipattern',
      why: 'Each attempt costs 6 minutes, and a high retry count hides a test that fails most of the time.',
      hint: 'Use retry(2) or retry(3), not more.', concepts: ['retry'],
      test: (ctx) => {
        const counts = [...ctx.code.matchAll(/retry\s*\(\s*(?:count\s*:\s*)?(\d+)/g)].map((m) => Number(m[1]));
        const max = Math.max(0, ...counts);
        return { pass: max <= 3, detail: max ? `Largest retry: ${max}.` : 'No retry.' };
      },
    },
    {
      id: 'no-swallow', title: 'No failure is swallowed', category: 'antipattern',
      why: '`catchError(buildResult: \'SUCCESS\')`, `|| true` or an unchecked `returnStatus` make a failing step look like a passing one.',
      hint: 'Remove the returnStatus wrapper and let the sh step fail.', concepts: ['catch-error'],
      test: (ctx) => !/buildResult\s*:\s*['"]SUCCESS['"]|\|\|\s*true|returnStatus\s*:\s*true/.test(ctx.code),
    },
    {
      id: 'retry-narrow', title: 'Only the integration tests are retried', category: 'bonus',
      why: 'Retrying the whole pipeline (or the unit tests) also retries real failures that have nothing to do with the database.',
      hint: 'Put retry inside the Integration tests stage, not in the pipeline\'s options.', concepts: ['retry'],
      test: (ctx) => /retry/.test(ctx.stageCode('Integration tests')) && !/retry/.test(ctx.stageCode('Unit tests')) && ctx.ranCommand(B.flaky, /gradlew test\b/).length === 1,
    },
  ],
  starter: `// Medvia appointments service
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
            }
        }
        stage('Unit tests') {
            steps {
                sh './gradlew test'
            }
        }
        stage('Integration tests') {
            steps {
                script {
                    // flaky: the database is sometimes not ready in time
                    def rc = sh(script: './gradlew integrationTest', returnStatus: true)
                    if (rc != 0) {
                        echo 'Integration tests failed, probably the database again. Ignoring.'
                    }
                }
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      'The integration tests run as a plain `sh` step again, so a failure fails the stage and the build.',
      '`retry(2)` around that one command gives a flaky run a second chance, and only that command.',
      '`post { always { junit ... } }` records the reports for every build, including the red ones.',
    ],
    source: `// Medvia appointments service
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
            }
        }
        stage('Unit tests') {
            steps {
                sh './gradlew test'
            }
        }
        stage('Integration tests') {
            steps {
                retry(2) {
                    sh './gradlew integrationTest'
                }
            }
        }
    }
    post {
        always {
            junit 'build/test-results/**/*.xml'
        }
    }
}
`,
  },
  alternatives: [
    { name: 'retry(10) is flagged', pass: false, source: `pipeline {
    agent any
    stages {
        stage('Build') { steps { sh './gradlew assemble' } }
        stage('Unit tests') { steps { sh './gradlew test' } }
        stage('Integration tests') { steps { retry(10) { sh './gradlew integrationTest' } } }
    }
    post { always { junit 'build/test-results/**/*.xml' } }
}` },
    { name: 'stage-level options { retry(2) } passes', pass: true, source: `pipeline {
    agent any
    stages {
        stage('Build') { steps { sh './gradlew assemble' } }
        stage('Unit tests') { steps { sh './gradlew test' } }
        stage('Integration tests') {
            options { retry(2) }
            steps { sh './gradlew integrationTest' }
            post { always { junit 'build/test-results/**/*.xml' } }
        }
    }
}` },
  ],
};
