// Beginner: gate a stage on the branch. The deploy runs for every build of the multibranch job.

const BUILDS = {
  main: 'Push to main',
  pr: 'Pull request #42',
  feature: 'Push to feature/cart',
};

export default {
  id: 'pr-deploys',
  title: 'Northwind: every pull request deploys to production',
  tagline: 'Someone opened a PR with half-finished checkout code, and it went live. The pipeline deploys every branch it builds.',
  industry: 'E-commerce',
  difficulty: 'beginner',
  estMinutes: 10,
  accent: '#f472b6',
  concepts: ['multibranch', 'when-branch', 'change-request', 'env-vars', 'before-agent'],
  story: 'Northwind sells garden furniture online. Their Jenkins job is a multibranch pipeline: it builds `main`, every feature branch and every pull request from the same Jenkinsfile. On Tuesday a developer opened a pull request with a half-finished checkout page to get early feedback. Ten minutes later customers saw it: the pipeline had deployed the PR build to production, as it does for every build. Your job: keep building and testing everything, but deploy only what lands on `main`.',
  facts: [
    { label: 'Jenkins job', value: 'Multibranch pipeline "shop-api"' },
    { label: 'Builds', value: 'main, feature/*, pull requests (PR-<n>)' },
    { label: 'Deploy target', value: 'production, via deploy.sh' },
    { label: 'BRANCH_NAME on a PR', value: 'PR-42 (not the source branch)' },
  ],
  goals: [
    'A push to main builds, tests and deploys',
    'Pull requests build and test, but never deploy',
    'Feature branches build and test, but never deploy',
  ],
  constraints: ['Keep the stage names: the release dashboard reads them', 'Keep the deploy in its own stage, so a skipped deploy shows as skipped'],
  hints: [
    'A stage can decide whether it runs with a `when { }` block, placed before `steps`.',
    'In a multibranch job, `when { branch \'main\' }` is true only for the build of the main branch.',
    'On a pull request BRANCH_NAME is `PR-42`, not the source branch name, so `branch \'main\'` is false there too.',
  ],
  test: {
    project: 'shop-api',
    contexts: [
      { name: BUILDS.main, note: 'A merge lands on main', kind: 'branch', branch: 'main', changedFiles: ['src/Checkout.java'] },
      { name: BUILDS.pr, note: 'A pull request from feature/checkout into main', kind: 'pr', pr: { id: 42, target: 'main', source: 'feature/checkout', title: 'WIP: new checkout' }, changedFiles: ['src/Checkout.java'] },
      { name: BUILDS.feature, note: 'A push to a feature branch, no PR yet', kind: 'branch', branch: 'feature/cart', changedFiles: ['src/Cart.java'] },
    ],
  },
  checks: [
    {
      id: 'main-deploys', title: 'A push to main deploys', category: 'core',
      why: 'Fixing the leak must not stop real releases: main is what customers should get.',
      hint: 'Make sure the Deploy stage still runs when BRANCH_NAME is main.', concepts: ['when-branch'],
      test: (ctx) => ({ pass: ctx.ran(BUILDS.main, 'Deploy') && ctx.result(BUILDS.main) === 'SUCCESS', detail: `Deploy on main: ${ctx.status(BUILDS.main, 'Deploy')}.` }),
    },
    {
      id: 'pr-skips', title: 'Pull requests do not deploy', category: 'core',
      why: 'A PR is code under review. Deploying it ships unreviewed code to customers.',
      hint: 'Add `when { branch \'main\' }` to the Deploy stage.', concepts: ['when-branch', 'change-request'],
      test: (ctx) => ({ pass: ctx.status(BUILDS.pr, 'Deploy') === 'skipped', detail: `Deploy on the PR build: ${ctx.status(BUILDS.pr, 'Deploy')}.` }),
    },
    {
      id: 'feature-skips', title: 'Feature branches do not deploy', category: 'core',
      why: 'A feature branch is work in progress. Only main is released.',
      hint: 'A `when { branch \'main\' }` covers feature branches as well as PRs.', concepts: ['when-branch'],
      test: (ctx) => ({ pass: ctx.status(BUILDS.feature, 'Deploy') === 'skipped', detail: `Deploy on feature/cart: ${ctx.status(BUILDS.feature, 'Deploy')}.` }),
    },
    {
      id: 'still-tested', title: 'Every build still builds and tests', category: 'core',
      why: 'The point of building PRs is to know they work before merging.',
      hint: 'Only the Deploy stage needs a condition; leave Build and Test alone.',
      test: (ctx) => {
        const missing = Object.values(BUILDS).flatMap((b) => ['Build', 'Test'].filter((s) => !ctx.ran(b, s)).map((s) => `${s} on ${b}`));
        return { pass: !missing.length, detail: missing.length ? `Did not run: ${missing.join(', ')}.` : 'Build and Test ran in all three builds.' };
      },
    },
    {
      id: 'visible-skip', title: 'The decision is a when condition, not an if', category: 'antipattern',
      why: 'With an `if` inside `script`, Jenkins shows the Deploy stage as green on every PR, as if it had deployed. A `when` shows it as skipped, and says why.',
      hint: 'Replace the `if` in the Deploy stage with a `when { }` block.', concepts: ['when-branch'],
      test: (ctx) => !/\bif\s*\(/.test(ctx.stageCode('Deploy')),
    },
    {
      id: 'before-agent', title: 'A skipped deploy allocates no agent', category: 'bonus',
      why: 'The Deploy stage runs on the "prod-deployer" agent. Without beforeAgent, Jenkins waits for that agent just to find out the stage is skipped.',
      hint: 'Add `beforeAgent true` inside the Deploy stage\'s `when { }`.', concepts: ['before-agent'],
      test: (ctx) => /beforeAgent\s+true/.test(ctx.stageCode('Deploy')),
    },
  ],
  starter: `// Northwind shop-api: a multibranch pipeline (main, feature branches and pull requests).
pipeline {
    agent any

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
        stage('Deploy') {
            agent { label 'prod-deployer' }
            steps {
                echo "Deploying \${env.BRANCH_NAME} to production"
                sh './deploy.sh production'
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      'Added `when { branch \'main\' }` to the Deploy stage: it runs for the main branch only.',
      'Pull requests are skipped too, because their BRANCH_NAME is `PR-42`, not `main`.',
      '`beforeAgent true` makes Jenkins evaluate the condition before waiting for the prod-deployer agent.',
      'Build and Test are untouched, so every branch and PR is still built and tested.',
    ],
    source: `// Northwind shop-api: a multibranch pipeline (main, feature branches and pull requests).
pipeline {
    agent any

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
        stage('Deploy') {
            agent { label 'prod-deployer' }
            when {
                beforeAgent true
                branch 'main'
            }
            steps {
                echo "Deploying \${env.BRANCH_NAME} to production"
                sh './deploy.sh production'
            }
        }
    }
}
`,
  },
  alternatives: [
    { name: 'an if inside script is flagged', pass: false, source: `pipeline { agent any
 stages {
  stage('Build') { steps { sh './gradlew assemble' } }
  stage('Test') { steps { sh './gradlew test' } }
  stage('Deploy') { steps { script { if (env.BRANCH_NAME == 'main') { sh './deploy.sh production' } } } }
 } }` },
    { name: 'not { changeRequest() } alone still deploys feature branches', pass: false, source: `pipeline { agent any
 stages {
  stage('Build') { steps { sh './gradlew assemble' } }
  stage('Test') { steps { sh './gradlew test' } }
  stage('Deploy') {
   when { not { changeRequest() } }
   steps { sh './deploy.sh production' }
  }
 } }` },
    { name: 'expression on BRANCH_NAME passes', pass: true, source: `pipeline { agent any
 stages {
  stage('Build') { steps { sh './gradlew assemble' } }
  stage('Test') { steps { sh './gradlew test' } }
  stage('Deploy') {
   when { expression { env.BRANCH_NAME == 'main' } }
   steps { sh './deploy.sh production' }
  }
 } }` },
  ],
};
