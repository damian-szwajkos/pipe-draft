// Jenkins pipeline basics (learn.html). Plain-language explanations of what a Jenkinsfile is made of,
// each with a minimal example, the parts that matter, common mistakes and places to try it.
// Text uses `code` for inline code and **bold**. `concepts` maps scenario concept ids (src/concepts.js)
// to a section, so concept chips in scenario briefs can link here. Same format as KubeDraft's guide.

export const GROUPS = [
  { id: 'start', title: 'Start here' },
  { id: 'when', title: 'Running the right stages' },
  { id: 'data', title: 'Variables, parameters & secrets' },
  { id: 'results', title: 'Results & reliability' },
  { id: 'flow', title: 'Speed & flow' },
  { id: 'beyond', title: 'Beyond one Jenkinsfile' },
];

export const SECTIONS = [
  // ---------------------------------------------------------------- start
  {
    id: 'jenkinsfile', group: 'start', title: 'Jenkinsfile & pipelines', kind: 'Pipeline',
    lead: 'A Jenkinsfile is the build, test and deploy process of a project, written as code and kept in the repository next to it. Jenkins reads it and runs it for every build.',
    body: [
      'There are two styles. **Declarative** pipelines start with `pipeline { }` and have a fixed structure: an `agent`, `stages`, and `steps` inside each stage. Jenkins validates that structure before it runs anything, so a typo fails in seconds with a clear message. **Scripted** pipelines start with `node { }` and are plain Groovy code: more freedom, fewer guard rails.',
      'Start with declarative. When you need real code (a loop, a computed value), put it in a `script { }` block inside `steps`. Everything in this guide is declarative unless it says otherwise.',
    ],
    analogy: 'A recipe card taped to the dish: whoever cooks it (any Jenkins, any branch) follows the same steps, and changes to the recipe are reviewed like changes to the dish.',
    code: `pipeline {
    agent any                    // where it runs
    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
            }
        }
        stage('Test') {
            steps {
                sh './gradlew test'
            }
        }
    }
}`,
    fields: [
      ['pipeline { }', 'The whole declarative pipeline. Everything else goes inside.'],
      ['agent', 'Where the build runs: `any` agent, a `label`, a Docker image, or `none`.'],
      ['stages / stage', 'The named phases you see in the Jenkins UI, run in order.'],
      ['steps', 'What a stage does: `sh`, `echo`, `junit`, `build`, and hundreds of plugin steps.'],
    ],
    mistakes: [
      'Writing Groovy (an `if`, a `def`) directly in `steps`: declarative only allows steps there. Wrap code in `script { }`.',
      'Mixing the styles: `node { }` inside `pipeline { }` is legal but almost never what you want.',
    ],
    tryIt: [{ label: 'Example: build, test, deploy', href: 'play.html?example=multibranch' }, { label: 'Example: common mistakes', href: 'play.html?example=mistakes' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/',
    concepts: ['declarative'],
  },
  {
    id: 'multibranch', group: 'start', title: 'Multibranch: branches, PRs & tags', kind: 'Job',
    lead: 'A multibranch job finds every branch, pull request and tag in a repository and runs the Jenkinsfile from each one, each in its own job.',
    body: [
      'Which build you are in is told by environment variables. `BRANCH_NAME` is `main` for the main branch, `PR-42` for pull request 42, and `v2.4.0` for a tag build. A PR build also sets `CHANGE_ID`, `CHANGE_TARGET` and `CHANGE_BRANCH`; a tag build sets `TAG_NAME`.',
      'This is why the same Jenkinsfile can do different things on `main` and on a PR: the stages check where they are running with `when` (next section). It is also why a careless pipeline deploys every PR: by default every stage runs for every build.',
    ],
    analogy: 'One recipe, many kitchens: the test kitchen (a PR), the main kitchen (main) and the banquet (a release tag) all follow the same card, and the card says which steps only the banquet does.',
    fields: [
      ['BRANCH_NAME', '`main`, `feature/cart`, `PR-42` or the tag name.'],
      ['CHANGE_ID / CHANGE_TARGET', 'Only on pull requests: the PR number and the branch it targets.'],
      ['TAG_NAME', 'Only on tag builds.'],
      ['BUILD_NUMBER', 'Counts per branch job: main #42 and PR-42 #3 are different jobs.'],
    ],
    mistakes: [
      'Expecting `BRANCH_NAME` to be the source branch on a PR: it is `PR-42`; the source is `CHANGE_BRANCH`.',
      'Forgetting that tags must be discovered: a multibranch job builds tags only when tag discovery is turned on.',
    ],
    tryIt: [{ label: 'Scenario: every PR deploys to production', href: 'play.html?s=pr-deploys' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/multibranch/',
    concepts: ['multibranch'],
  },
  {
    id: 'steps', group: 'start', title: 'Stages, steps & script blocks', kind: 'Step',
    lead: 'Stages group the work; steps do it. Most steps run a command (`sh`), record something (`junit`, `archiveArtifacts`) or wrap other steps (`dir`, `withCredentials`).',
    body: [
      '`sh` runs a shell command on the agent and fails the stage when the command exits non-zero. `sh(script: \'...\', returnStdout: true)` gives you the output instead, and `returnStatus: true` gives you the exit code (and then a failure no longer fails anything, so check it).',
      'A `script { }` block lets you write Groovy: variables, `if`, loops, calls that return values. Keep it small. Decisions about whether a stage runs belong in `when`, not in an `if` inside `script`, because only `when` shows the stage as skipped.',
    ],
    code: `stage('Version') {
    steps {
        script {
            def sha = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
            env.VERSION = "1.4.0-\${sha}"
        }
        echo "Building \${env.VERSION}"
    }
}`,
    fields: [
      ['sh \'cmd\'', 'Run a command; a non-zero exit fails the stage.'],
      ['returnStdout: true', 'Return the output (trim it: it ends with a newline).'],
      ['dir(\'path\') { }', 'Run the steps inside in a subdirectory of the workspace.'],
      ['script { }', 'Groovy code inside declarative steps.'],
    ],
    mistakes: [
      'Forgetting `.trim()` on `returnStdout`: the trailing newline ends up in tags and URLs.',
      'Ignoring the exit code from `returnStatus: true`: the step can no longer fail the build.',
    ],
    tryIt: [{ label: 'Example: scripted pipeline', href: 'play.html?example=scripted' }],
    docs: 'https://www.jenkins.io/doc/pipeline/steps/workflow-durable-task-step/',
    concepts: [],
  },
  {
    id: 'agent', group: 'start', title: 'Agents & executors', kind: 'Agent',
    lead: 'An agent is a machine (or container) that runs builds; each has a few executors, one per build running on it at a time. A build waits in the queue until an executor is free.',
    body: [
      '`agent any` at the top of the pipeline takes one executor for the whole build, from the first stage to the end, including any time spent waiting. With `agent none` at the top, each stage declares its own `agent` and holds an executor only while it runs.',
      'Executors are the scarce resource of a Jenkins installation. A build that hangs, or waits days for an approval while holding one, blocks everyone else\'s builds.',
    ],
    analogy: 'Executors are the checkout lanes of a supermarket: a customer who stops to make a phone call at the till blocks the whole lane.',
    code: `pipeline {
    agent none
    stages {
        stage('Build') {
            agent { label 'linux' }
            steps { sh 'make build' }
        }
        stage('Deploy') {
            agent { docker { image 'alpine/helm:3.14' } }
            steps { sh 'helm upgrade --install app ./chart' }
        }
    }
}`,
    fields: [
      ['agent any', 'Any free executor, for the whole pipeline (or the stage).'],
      ['agent { label \'linux\' }', 'An executor on an agent with that label.'],
      ['agent { docker { image \'...\' } }', 'Run the steps in a container of that image.'],
      ['agent none', 'Nothing at the top: each stage brings its own.'],
    ],
    mistakes: [
      'Holding an executor while waiting: an `input` step inside an agent, or a long `sleep`.',
      'Different stages on different agents without `stash`: each agent has its own empty workspace.',
    ],
    tryIt: [{ label: 'Scenario: four executors, all waiting', href: 'play.html?s=hung-builds' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#agent',
    concepts: ['agent-none'],
  },

  // ---------------------------------------------------------------- when
  {
    id: 'when', group: 'when', title: 'when: run a stage only sometimes', kind: 'Condition',
    lead: 'A `when` block decides whether a stage runs in this build. A skipped stage shows as skipped in Jenkins, with the reason, and its steps never run.',
    body: [
      'The built-in conditions cover the common cases. `branch \'main\'` checks `BRANCH_NAME` (a glob pattern, so `release/*` works). `changeRequest()` is true on pull requests, and takes filters like `target: \'main\'`. `buildingTag()` is true on any tag build; `tag \'v*\'` only on tags that match.',
      'On a pull request `BRANCH_NAME` is `PR-42`, so `branch \'main\'` is false there. That is usually exactly what you want for a deploy stage: it runs for main and for nothing else.',
    ],
    code: `stage('Deploy') {
    when { branch 'main' }
    steps { sh './deploy.sh production' }
}
stage('Release') {
    when { tag 'v*' }
    steps { sh "npm version --no-git-tag-version \${env.TAG_NAME.substring(1)}" }
}`,
    fields: [
      ['branch \'main\'', 'BRANCH_NAME matches (glob by default; `comparator: \'REGEXP\'` for a regex).'],
      ['changeRequest()', 'A pull request build; `changeRequest target: \'main\'` narrows it.'],
      ['buildingTag()', 'Any tag build.'],
      ['tag \'v*\'', 'A tag build whose tag matches the pattern.'],
      ['environment name: \'X\', value: \'y\'', 'An environment variable has that value.'],
    ],
    mistakes: [
      'Gating a deploy with an `if` inside `script`: the stage shows green on every build whether it deployed or not.',
      '`buildingTag()` for releases when other tags exist too (nightly-*, test-*): they release as well.',
    ],
    tryIt: [{ label: 'Scenario: every PR deploys to production', href: 'play.html?s=pr-deploys' }, { label: 'Scenario: releases nobody tagged', href: 'play.html?s=release-on-tag' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#when',
    concepts: ['when-branch', 'change-request', 'when-tag'],
  },
  {
    id: 'when-combine', group: 'when', title: 'Combining conditions', kind: 'Condition',
    lead: 'Conditions combine with `allOf`, `anyOf` and `not`, and `expression { }` covers anything the built-ins don\'t: a parameter, a computed value.',
    body: [
      'All top-level conditions in a `when` must be true (an implicit `allOf`). Use `anyOf { }` for "either", and `not { }` to invert. `expression { params.BUILD_TYPE == \'PreRelease\' }` is Groovy that returns true or false.',
      'By default Jenkins takes the stage\'s agent first and evaluates `when` afterwards. `beforeAgent true` evaluates it first, so a skipped stage never waits in the queue for an agent. `beforeInput true` does the same for a stage\'s `input`.',
    ],
    code: `stage('Deploy') {
    agent { label 'prod-deployer' }
    when {
        beforeAgent true
        allOf {
            branch 'main'
            not { changeRequest() }
            expression { params.DEPLOY }
        }
    }
    steps { sh './deploy.sh' }
}`,
    fields: [
      ['allOf { }', 'Every condition inside is true (the default at the top level).'],
      ['anyOf { }', 'At least one is true.'],
      ['not { }', 'The condition inside is false.'],
      ['expression { }', 'A Groovy expression; its result is the condition.'],
      ['beforeAgent true', 'Evaluate before allocating the stage\'s agent.'],
    ],
    mistakes: [
      '`expression { env.BRANCH_NAME == \'main\' }` where `branch \'main\'` would do: the built-in condition is clearer in the stage view.',
      'Comparing a boolean parameter to a string (`params.DEPLOY == \'true\'`): booleanParam values are booleans.',
    ],
    tryIt: [{ label: 'Example: parameters, retry, triggeredBy', href: 'play.html?example=params' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#when',
    concepts: ['when-combinators', 'when-expression', 'before-agent'],
  },
  {
    id: 'changeset', group: 'when', title: 'changeset: build only what changed', kind: 'Condition',
    lead: '`changeset \'frontend/**\'` is true when the commits in this build touch a file under frontend/. In a monorepo it lets each part build only when it changed.',
    body: [
      'Patterns are Ant-style globs: `*` matches within one directory, `**` across directories. `changelog \'.*\\[release\\].*\'` matches commit messages instead of paths.',
      'The catch: the first build of a new branch has no previous build to compare with, so its changeset is empty and every changeset condition is false. Without a fallback, a new branch builds nothing and looks green. `expression { currentBuild.previousBuild == null }` is true only on that first build.',
    ],
    code: `stage('Frontend') {
    when {
        anyOf {
            changeset 'frontend/**'
            expression { currentBuild.previousBuild == null }
        }
    }
    steps { dir('frontend') { sh 'npm ci && npm test' } }
}`,
    fields: [
      ['changeset \'dir/**\'', 'A changed file matches the pattern.'],
      ['changeset pattern: \'*.md\', caseSensitive: true', 'Long form, with options.'],
      ['changelog \'regex\'', 'A commit message in this build matches.'],
    ],
    mistakes: [
      'No fallback for the first build of a branch: nothing is built or tested.',
      'Forgetting shared files: a change to the root build.gradle affects the backend without touching backend/.',
    ],
    tryIt: [{ label: 'Scenario: every commit builds everything', href: 'play.html?s=monorepo' }, { label: 'Example: monorepo', href: 'play.html?example=monorepo' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#when',
    concepts: ['changeset'],
  },

  // ---------------------------------------------------------------- data
  {
    id: 'environment', group: 'data', title: 'Environment variables', kind: 'env',
    lead: 'Jenkins describes every build in environment variables (`BRANCH_NAME`, `BUILD_NUMBER`, `WORKSPACE` ...), and `environment { }` adds your own, for the whole pipeline or one stage.',
    body: [
      'In Groovy you read them as `env.BRANCH_NAME`; in a shell command the shell reads `$BRANCH_NAME` itself. Assigning `env.VERSION = \'1.4.0\'` in a `script` block sets one for the rest of the build.',
      'Values are always strings. `env.RETRIES = 3` stores "3"; compare with `\'3\'` or convert with `.toInteger()`.',
    ],
    code: `pipeline {
    agent any
    environment {
        IMAGE = "registry.example.com/shop:\${env.BUILD_NUMBER}"
    }
    stages {
        stage('Image') {
            steps { sh 'docker build -t $IMAGE .' }
        }
    }
}`,
    fields: [
      ['env.BUILD_NUMBER', 'The build\'s number in this job.'],
      ['env.WORKSPACE', 'The working directory on the agent.'],
      ['env.GIT_COMMIT', 'The commit being built (after checkout).'],
      ['env.JOB_NAME', 'Full job name, e.g. shop-api/main.'],
    ],
    mistakes: [
      'Expecting a number back: every env value is a string.',
      'Setting `env.X` in one parallel branch and reading it in another: the order is not defined.',
    ],
    tryIt: [{ label: 'Example: plugins and shared library', href: 'play.html?example=plugins' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/jenkinsfile/#using-environment-variables',
    concepts: ['env-vars'],
  },
  {
    id: 'parameters', group: 'data', title: 'Build parameters', kind: 'params',
    lead: '`parameters { }` declares inputs a person fills in when they start a build by hand ("Build with Parameters"): strings, choices, booleans.',
    body: [
      'Read them as `params.NAME`. Branch pushes, PRs and timers start builds with the default values, so the defaults must be safe: a default of "deploy to production" deploys on every push.',
      'Parameters are also the contract between jobs: when one pipeline starts another with `build job:`, it passes values by these names. A name the other job doesn\'t declare is silently dropped.',
    ],
    code: `parameters {
    choice(name: 'BUILD_TYPE', choices: ['Snapshot', 'PreRelease', 'Release'])
    string(name: 'VERSION', defaultValue: '', description: 'Image tag')
    booleanParam(name: 'DEPLOY_STAGING', defaultValue: false)
}`,
    fields: [
      ['string(name:, defaultValue:)', 'Free text.'],
      ['choice(name:, choices: [...])', 'A list; the first choice is the default.'],
      ['booleanParam(name:, defaultValue:)', 'A checkbox; `params.X` is a boolean.'],
      ['params.NAME', 'Read a value (the default on automatic builds).'],
    ],
    mistakes: [
      'An unsafe default: automatic builds always use it.',
      'Adding a parameter and expecting the very first build to show the form: Jenkins learns the parameters from a build that ran.',
    ],
    tryIt: [{ label: 'Example: parameters, retry, triggeredBy', href: 'play.html?example=params' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#parameters',
    concepts: ['parameters'],
  },
  {
    id: 'credentials', group: 'data', title: 'Credentials & secrets', kind: 'Secret',
    lead: 'Passwords, tokens and keys live in the Jenkins credentials store, encrypted. A pipeline binds one to environment variables for as long as it needs it, and Jenkins masks it in the log.',
    body: [
      '`credentials(\'id\')` in an `environment` block binds a secret for the whole pipeline (a username/password also gets `_USR` and `_PSW` variables). `withCredentials([...]) { }` binds it only for the steps inside, which is tighter.',
      'Quote carefully. In `sh "curl -H \'Bearer ${TOKEN}\'"` (double quotes) Groovy puts the secret into the command text before the shell runs it, where it can leak into logs and process lists; Jenkins warns about it. In `sh \'curl -H "Bearer $TOKEN"\'` (single quotes) the shell reads the variable itself.',
    ],
    code: `withCredentials([usernamePassword(credentialsId: 'registry-ci',
        usernameVariable: 'REG_USER', passwordVariable: 'REG_PASS')]) {
    sh 'echo $REG_PASS | docker login -u $REG_USER --password-stdin registry.example.com'
}`,
    fields: [
      ['credentials(\'id\')', 'Bind a credential in `environment { }`.'],
      ['string(credentialsId:, variable:)', 'A secret text, in withCredentials.'],
      ['usernamePassword(...)', 'A username and a password, into two variables.'],
      ['sshUserPrivateKey(...)', 'A key file path (and user), for ssh and git.'],
    ],
    mistakes: [
      'A password written in the Jenkinsfile: everyone who can read the repo has it, forever (git history).',
      'Double-quoted commands with secrets, and `echo`ing a secret to debug.',
    ],
    tryIt: [{ label: 'Scenario: the registry password is in git', href: 'play.html?s=leaky-secrets' }, { label: 'Example: credentials and input', href: 'play.html?example=secrets' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/jenkinsfile/#handling-credentials',
    concepts: ['credentials', 'string-interpolation'],
  },

  // ---------------------------------------------------------------- results
  {
    id: 'post', group: 'results', title: 'post: after a stage or the build', kind: 'post',
    lead: '`post { }` runs steps after a stage or the whole pipeline, depending on how it went: always, on success, on failure, when the result changed.',
    body: [
      'The conditions run in a fixed order: always, changed, fixed, regression, aborted, failure, success, unstable, unsuccessful, cleanup. `fixed` means "this build passed and the previous one did not"; `regression` the opposite.',
      'Use `always` for things that must happen whatever the result, such as recording test reports. Use `failure` and `fixed` for notifications, so people hear when something breaks and when it is repaired, not about every green build.',
    ],
    code: `post {
    always  { junit 'build/test-results/**/*.xml' }
    failure { slackSend channel: '#builds', message: "Broken: \${env.JOB_NAME} #\${env.BUILD_NUMBER}" }
    fixed   { slackSend channel: '#builds', message: "Fixed: \${env.JOB_NAME}" }
    cleanup { cleanWs() }
}`,
    fields: [
      ['always', 'Every time, whatever the result.'],
      ['failure / success / unstable', 'Only for that result.'],
      ['fixed / regression', 'The result changed compared with the previous build.'],
      ['cleanup', 'Last of all, after the other conditions.'],
    ],
    mistakes: [
      'Recording test reports in `steps` after the tests: when tests fail, the step is never reached.',
      'Notifying on `always`: people learn to ignore the channel.',
    ],
    tryIt: [{ label: 'Scenario: integration tests that never fail', href: 'play.html?s=flaky-tests' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#post',
    concepts: ['post'],
  },
  {
    id: 'results', group: 'results', title: 'Build results', kind: 'Result',
    lead: 'A build ends as SUCCESS, UNSTABLE, FAILURE, ABORTED or NOT_BUILT. A failing step fails its stage and, unless something catches it, the build.',
    body: [
      '`junit` records test results; failed tests make the build UNSTABLE (yellow), not FAILURE. `unstable \'reason\'` sets UNSTABLE yourself. `catchError(buildResult: \'FAILURE\', stageResult: \'FAILURE\') { }` records a failure but lets the pipeline continue.',
      'Be honest about results. `|| true`, an unchecked `returnStatus`, or `catchError(buildResult: \'SUCCESS\')` turn a real failure into a green build, and a green build that hides failures is worse than a red one.',
    ],
    code: `stage('Lint') {
    steps {
        catchError(buildResult: 'UNSTABLE', stageResult: 'FAILURE') {
            sh 'npm run lint'
        }
    }
}`,
    fields: [
      ['junit \'**/*.xml\'', 'Record test reports; failed tests mean UNSTABLE.'],
      ['unstable \'msg\'', 'Mark the build UNSTABLE and go on.'],
      ['error \'msg\'', 'Fail the build here.'],
      ['catchError(...) { }', 'Record a failure, continue the pipeline.'],
    ],
    mistakes: [
      'Swallowing failures to make flaky tests go away: the next real bug sails through.',
      'Using `error` to skip a stage: that fails the build; use `when`.',
    ],
    tryIt: [{ label: 'Scenario: integration tests that never fail', href: 'play.html?s=flaky-tests' }],
    docs: 'https://www.jenkins.io/doc/pipeline/steps/workflow-basic-steps/',
    concepts: ['junit', 'catch-error'],
  },
  {
    id: 'retry-timeout', group: 'results', title: 'retry & timeout', kind: 'Option',
    lead: '`retry(n) { }` runs a block again when it fails, up to n attempts in all. `timeout(...) { }` aborts a block that runs too long. Both work as steps, and in `options { }` for a stage or the pipeline.',
    body: [
      'Retry flaky infrastructure (a database that starts slowly, a registry that times out), not flaky code, and keep the count low: each attempt costs the block\'s full time, and a high count hides a test that fails most of the time.',
      'Every pipeline should have a global timeout. A command that waits forever (a hung network call, a smoke test against a dead environment) otherwise holds its executor forever.',
    ],
    code: `pipeline {
    agent any
    options { timeout(time: 1, unit: 'HOURS') }
    stages {
        stage('Integration tests') {
            steps {
                retry(2) {
                    sh './gradlew integrationTest'
                }
            }
        }
    }
}`,
    fields: [
      ['retry(2) { }', 'At most 2 attempts in all.'],
      ['timeout(time: 10, unit: \'MINUTES\') { }', 'Abort the block after 10 minutes.'],
      ['options { timeout(...) }', 'A limit for the whole pipeline (or one stage).'],
    ],
    mistakes: [
      '`retry(10)` around a whole pipeline: real failures take ten times as long to report.',
      'No timeout anywhere: one hung build takes an executor until someone notices.',
    ],
    tryIt: [{ label: 'Scenario: four executors, all waiting', href: 'play.html?s=hung-builds' }, { label: 'Example: parameters, retry, triggeredBy', href: 'play.html?example=params' }],
    docs: 'https://www.jenkins.io/doc/pipeline/steps/workflow-basic-steps/#retry-retry-the-body-up-to-n-times',
    concepts: ['retry', 'timeout'],
  },

  // ---------------------------------------------------------------- flow
  {
    id: 'parallel', group: 'flow', title: 'Parallel stages', kind: 'parallel',
    lead: 'Stages inside `parallel { }` run at the same time, each on its own executor. The group takes as long as its slowest branch.',
    body: [
      'Independent work (test suites, builds for several platforms) belongs in parallel. By default a failing branch lets the others finish; `failFast true` on the parallel stage, or `options { parallelsAlwaysFailFast() }`, aborts them as soon as one fails, so a broken build is reported early.',
      'Branches may run on different agents, each with its own workspace. Build once, `stash` the result, and `unstash` it in each branch instead of building again.',
    ],
    code: `stage('Tests') {
    failFast true
    parallel {
        stage('Unit')        { steps { unstash 'app'; sh './gradlew test' } }
        stage('Integration') { steps { unstash 'app'; sh './gradlew integrationTest' } }
        stage('UI')          { steps { unstash 'app'; sh './gradlew uiTest' } }
    }
}`,
    fields: [
      ['parallel { stage... }', 'Run the stages inside at the same time.'],
      ['failFast true', 'Abort the other branches when one fails.'],
      ['stash name: \'app\', includes: \'...\'', 'Save files for later stages of this build.'],
      ['unstash \'app\'', 'Restore them, on any agent.'],
      ['matrix { axes { ... } }', 'The same stages for every combination of axis values.'],
    ],
    mistakes: [
      'Rebuilding in every branch: triple the work, and three slightly different artifacts tested.',
      'Parallel branches that write the same files in a shared workspace.',
    ],
    tryIt: [{ label: 'Scenario: 40 minutes to find a typo', href: 'play.html?s=parallel-tests' }, { label: 'Example: matrix build', href: 'play.html?example=matrix' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#parallel',
    concepts: ['parallel', 'fail-fast', 'stash'],
  },
  {
    id: 'input', group: 'flow', title: 'Approvals with input', kind: 'input',
    lead: '`input` pauses the build until a person clicks Proceed or Abort. Abort ends the build as ABORTED.',
    body: [
      'As a step inside `steps`, `input` runs on the agent and keeps its executor for the whole wait, which can be a weekend. As a stage directive (`input { message \'...\' }` next to `steps`), Jenkins asks before it takes the stage\'s agent, so waiting costs nothing, provided the pipeline itself has `agent none`.',
      'Wrap long waits in a timeout, so an approval nobody gives ends the build instead of keeping it open forever.',
    ],
    code: `stage('Deploy') {
    agent { label 'linux' }
    input {
        message 'Ship to production?'
        ok 'Ship it'
        submitter 'release-managers'
    }
    steps { sh './deploy.sh production' }
}`,
    fields: [
      ['input { message \'...\' }', 'A stage directive: asked before the stage\'s agent.'],
      ['ok \'...\'', 'The text of the Proceed button.'],
      ['submitter \'group\'', 'Who may approve.'],
      ['parameters { }', 'Ask for values as part of the approval.'],
    ],
    mistakes: [
      'An `input` step inside an agent: the executor is held for days.',
      'No timeout around an approval: abandoned builds pile up.',
    ],
    tryIt: [{ label: 'Scenario: four executors, all waiting', href: 'play.html?s=hung-builds' }, { label: 'Example: credentials and input', href: 'play.html?example=secrets' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#input',
    concepts: ['input'],
  },
  {
    id: 'options', group: 'flow', title: 'options: pipeline-wide settings', kind: 'options',
    lead: '`options { }` sets how the whole pipeline (or one stage) behaves: time limits, retries, build retention, concurrency.',
    body: [
      'Two belong in almost every pipeline: a `timeout`, so a hung build ends, and a `buildDiscarder`, so old builds are deleted before their logs and artifacts fill the controller\'s disk.',
      '`disableConcurrentBuilds()` queues a new build of the same branch until the previous one finishes, useful for deploy pipelines. `skipStagesAfterUnstable()` stops after the build becomes UNSTABLE.',
    ],
    code: `options {
    timeout(time: 1, unit: 'HOURS')
    buildDiscarder(logRotator(numToKeepStr: '30'))
    disableConcurrentBuilds()
    timestamps()
}`,
    fields: [
      ['timeout(...)', 'Abort the build after this long.'],
      ['buildDiscarder(logRotator(numToKeepStr: \'30\'))', 'Keep only the last 30 builds.'],
      ['disableConcurrentBuilds()', 'One build of this job at a time.'],
      ['retry(n)', 'Retry the whole pipeline (rarely what you want).'],
      ['skipDefaultCheckout()', 'Don\'t check out the repo automatically.'],
    ],
    mistakes: [
      'No build retention: the controller\'s disk fills up and Jenkins stops.',
      '`retry` at pipeline level for one flaky step: it repeats everything.',
    ],
    tryIt: [{ label: 'Scenario: four executors, all waiting', href: 'play.html?s=hung-builds' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/syntax/#options',
    concepts: ['build-discarder'],
  },

  // ---------------------------------------------------------------- beyond
  {
    id: 'downstream', group: 'beyond', title: 'Starting other jobs', kind: 'build',
    lead: '`build job: \'name\'` starts another job, passing it parameters. By default it waits, and the other build\'s result becomes the step\'s result.',
    body: [
      'Names resolve like paths: relative to the calling job\'s folder first, then from the root. In a multibranch project, `shop-api/prerelease` is the prerelease branch of shop-api (a branch with a slash is URL-encoded: `shop-api/release%2F1.4`).',
      '`wait: false` starts the build and moves on: you never learn whether it failed. `propagate: false` waits but doesn\'t fail when it fails. Both are fine for fire-and-forget jobs, and dangerous for a deploy you depend on.',
    ],
    code: `stage('Staging') {
    when { expression { params.BUILD_TYPE == 'PreRelease' } }
    steps {
        build job: 'deploy-staging', parameters: [
            string(name: 'VERSION', value: env.RC_VERSION),
            string(name: 'TARGET', value: 'staging')
        ]
    }
}`,
    fields: [
      ['build job: \'name\'', 'Start that job and wait for it.'],
      ['parameters: [string(name:, value:)]', 'Values by the other job\'s parameter names.'],
      ['wait: false', 'Don\'t wait (and don\'t learn the result).'],
      ['propagate: false', 'Wait, but don\'t fail when it fails; the step returns its result.'],
    ],
    mistakes: [
      'A parameter name the other job doesn\'t declare: Jenkins drops it without an error.',
      '`wait: false` on a deploy the rest of the release depends on.',
    ],
    tryIt: [{ label: 'Scenario: the release candidate that never reached staging', href: 'play.html?s=prerelease-chain' }, { label: 'Example: one pipeline starts another', href: 'play.html?example=chain' }],
    docs: 'https://www.jenkins.io/doc/pipeline/steps/pipeline-build-step/',
    concepts: ['build-step'],
  },
  {
    id: 'libraries', group: 'beyond', title: 'Plugins & shared libraries', kind: 'Library',
    lead: 'Most steps come from plugins (Slack, Artifactory, Vault, AWS ...), and teams share their own steps through shared libraries loaded with `@Library`.',
    body: [
      'A shared library is a repository Jenkins loads before the pipeline runs. Each `vars/deployTo.groovy` becomes a step `deployTo(...)` or a global `deployTo.something()`. Libraries keep twenty pipelines from copying the same 200 lines.',
      'PipeDraft has none of these installed. It recognises some 190 common plugin steps, credential bindings and classes, and stands in for them: each call is logged and succeeds, and a mock rule in a run context can make one fail or return a value. The run lists everything it mocked this way.',
    ],
    code: `@Library('acme-pipeline-lib@v3') _

pipeline {
    agent any
    stages {
        stage('Deploy') {
            steps {
                deployTo env: 'staging', version: env.VERSION   // vars/deployTo.groovy
                rtUpload serverId: 'artifactory', spec: '...'     // JFrog Artifactory plugin
            }
        }
    }
}`,
    fields: [
      ['@Library(\'name@version\') _', 'Load a shared library (pin a version).'],
      ['library \'name\'', 'Load one at runtime, from a step.'],
      ['vars/name.groovy', 'A global step or object the library defines.'],
    ],
    mistakes: [
      'An unpinned library: every pipeline changes when someone pushes to its main branch.',
      'Business logic in the Jenkinsfile that every repo copies: put it in the library.',
    ],
    tryIt: [{ label: 'Example: plugins, shared library, cloud credentials', href: 'play.html?example=plugins' }],
    docs: 'https://www.jenkins.io/doc/book/pipeline/shared-libraries/',
    concepts: [],
  },
];

// concept id -> guide section id (for "Basics guide" links in scenario briefs)
export const GUIDE_FOR_CONCEPT = Object.fromEntries(SECTIONS.flatMap((s) => (s.concepts || []).map((c) => [c, s.id])));
