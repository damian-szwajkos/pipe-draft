// Intermediate: changeset conditions, including the first build of a branch (which has no changeset).

const B = { fe: 'Frontend change', be: 'Backend change', docs: 'Docs only', first: 'First build of feature/search' };

export default {
  id: 'monorepo',
  title: 'Atlas Media: every commit builds everything',
  tagline: 'A typo fix in the docs takes 35 minutes of CI, because the frontend and the backend are rebuilt for every change.',
  industry: 'Media & streaming',
  difficulty: 'intermediate',
  estMinutes: 20,
  accent: '#60a5fa',
  concepts: ['changeset', 'when-combinators', 'when-expression', 'multibranch'],
  story: 'Atlas Media keeps its streaming site in one repository: `frontend/` (a React app, 15 minutes to build and test), `backend/` (a Java API, 20 minutes) and `docs/`. The pipeline builds both apps for every commit, so the queue is long and a docs typo waits 35 minutes. Build only what changed. One catch the team learnt the hard way: the first build of a new branch has no changeset to compare against, and it must build everything.',
  facts: [
    { label: 'frontend/', value: 'React app, ~15 min' },
    { label: 'backend/', value: 'Java API, ~20 min (also needs a rebuild when build.gradle changes)' },
    { label: 'docs/', value: 'Markdown, no build' },
    { label: 'First build of a branch', value: 'No changeset: currentBuild.previousBuild is null' },
  ],
  goals: [
    'A frontend change builds only the frontend',
    'A backend change builds only the backend',
    'A docs-only change builds neither app',
    'The first build of a new branch builds both',
  ],
  constraints: ['Keep the stage names Frontend and Backend'],
  hints: [
    '`when { changeset \'frontend/**\' }` runs a stage only when the build\'s changes touch a file under frontend/.',
    '`anyOf { ... }` combines conditions: the stage runs when any of them is true.',
    'On the first build of a branch there is no previous build: `expression { currentBuild.previousBuild == null }` is true only then.',
  ],
  test: {
    project: 'atlas-web',
    contexts: [
      { name: B.fe, note: 'A change under frontend/', kind: 'branch', branch: 'main', changedFiles: ['frontend/src/Player.tsx', 'frontend/package.json'] },
      { name: B.be, note: 'A change under backend/', kind: 'branch', branch: 'main', changedFiles: ['backend/src/main/java/atlas/Catalog.java'] },
      { name: B.docs, note: 'A typo fix in the docs', kind: 'branch', branch: 'main', changedFiles: ['docs/setup.md'] },
      { name: B.first, note: 'A new branch is pushed: Jenkins has no previous build to compare with', kind: 'branch', branch: 'feature/search', changedFiles: [], previousResult: 'none' },
    ],
  },
  checks: [
    {
      id: 'fe-only', title: 'A frontend change builds only the frontend', category: 'core',
      why: 'Twenty minutes of backend build for a CSS change is twenty minutes another team waits in the queue.',
      hint: 'Give the Backend stage `when { changeset \'backend/**\' }`.', concepts: ['changeset'],
      test: (ctx) => ({ pass: ctx.ran(B.fe, 'Frontend') && !ctx.ran(B.fe, 'Backend'), detail: `Frontend ${ctx.status(B.fe, 'Frontend')}, Backend ${ctx.status(B.fe, 'Backend')}.` }),
    },
    {
      id: 'be-only', title: 'A backend change builds only the backend', category: 'core',
      why: 'The same for the other side.',
      hint: 'Give the Frontend stage `when { changeset \'frontend/**\' }`.', concepts: ['changeset'],
      test: (ctx) => ({ pass: ctx.ran(B.be, 'Backend') && !ctx.ran(B.be, 'Frontend'), detail: `Frontend ${ctx.status(B.be, 'Frontend')}, Backend ${ctx.status(B.be, 'Backend')}.` }),
    },
    {
      id: 'docs-nothing', title: 'A docs-only change builds neither app', category: 'core',
      why: 'Docs changes are the most common kind of commit, and they need no app build at all.',
      hint: 'With changeset conditions on both stages, a docs change matches neither.', concepts: ['changeset'],
      test: (ctx) => ({ pass: !ctx.ran(B.docs, 'Frontend') && !ctx.ran(B.docs, 'Backend'), detail: `Frontend ${ctx.status(B.docs, 'Frontend')}, Backend ${ctx.status(B.docs, 'Backend')}.` }),
    },
    {
      id: 'first-build', title: 'The first build of a new branch builds both', category: 'core',
      why: 'The first build has no changeset, so a changeset condition is false and nothing is built. The branch then looks green without ever having been built or tested.',
      hint: 'Use `anyOf { changeset \'frontend/**\'; expression { currentBuild.previousBuild == null } }`.', concepts: ['when-combinators', 'when-expression'],
      test: (ctx) => ({ pass: ctx.ran(B.first, 'Frontend') && ctx.ran(B.first, 'Backend'), detail: `Frontend ${ctx.status(B.first, 'Frontend')}, Backend ${ctx.status(B.first, 'Backend')}.` }),
    },
    {
      id: 'no-if', title: 'Stages are skipped with when, not emptied with if', category: 'antipattern',
      why: 'A stage whose steps are wrapped in an `if` still runs (and takes an agent), and it shows as green whether it built anything or not.',
      hint: 'Put the decision in `when { }` so the stage shows as skipped.',
      test: (ctx) => !/\bif\s*\(/.test(ctx.stageCode('Frontend') + ctx.stageCode('Backend')),
    },
    {
      id: 'gradle', title: 'A change to build.gradle rebuilds the backend', category: 'bonus',
      why: 'The backend\'s dependencies live in the root build.gradle: a version bump there changes the backend without touching backend/.',
      hint: 'Add `changeset \'build.gradle\'` to the Backend stage\'s anyOf.', concepts: ['changeset'],
      test: (ctx) => /changeset\s*\(?\s*(pattern\s*:\s*)?['"][^'"]*build\.gradle/.test(ctx.stageCode('Backend')),
    },
  ],
  starter: `// Atlas Media: frontend/, backend/ and docs/ in one repository.
pipeline {
    agent any

    stages {
        stage('Frontend') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm test'
                    sh 'npm run build'
                }
            }
        }
        stage('Backend') {
            steps {
                sh './gradlew :backend:check :backend:bootJar'
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      'Each app stage has a `when` with `anyOf`: its own directory changed, or this is the first build of the branch.',
      '`expression { currentBuild.previousBuild == null }` is true only for the first build, which has no changeset.',
      'The backend also rebuilds when the root build.gradle changes.',
      'A docs-only change matches neither stage, so both show as skipped.',
    ],
    source: `// Atlas Media: frontend/, backend/ and docs/ in one repository.
pipeline {
    agent any

    stages {
        stage('Frontend') {
            when {
                anyOf {
                    changeset 'frontend/**'
                    expression { currentBuild.previousBuild == null }
                }
            }
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm test'
                    sh 'npm run build'
                }
            }
        }
        stage('Backend') {
            when {
                anyOf {
                    changeset 'backend/**'
                    changeset 'build.gradle'
                    expression { currentBuild.previousBuild == null }
                }
            }
            steps {
                sh './gradlew :backend:check :backend:bootJar'
            }
        }
    }
}
`,
  },
  alternatives: [
    { name: 'changeset alone skips the first build', pass: false, source: `pipeline {
    agent any
    stages {
        stage('Frontend') {
            when { changeset 'frontend/**' }
            steps { sh 'npm ci' }
        }
        stage('Backend') {
            when { changeset 'backend/**' }
            steps { sh './gradlew :backend:check' }
        }
    }
}` },
  ],
};
