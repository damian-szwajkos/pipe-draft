// Intermediate: timeouts, the input directive and build retention. Builds hang for days and hold executors.

const B = { approved: 'Release approved', hung: 'Smoke test hangs', rejected: 'Release rejected' };
const HOUR = 3600;

export default {
  id: 'hung-builds',
  title: 'Freightly: four executors, all waiting',
  tagline: 'A smoke test that never returns and a release approval nobody clicks have taken every executor. Nothing else can build.',
  industry: 'Logistics',
  difficulty: 'intermediate',
  estMinutes: 20,
  accent: '#fbbf24',
  concepts: ['timeout', 'input', 'agent-none', 'build-discarder', 'before-agent'],
  story: 'Freightly\'s Jenkins has four executors. On Monday morning all four were busy, and the queue was 30 builds long. Two builds were stuck in "Smoke test": the staging environment had hung, and the smoke script waits forever for an answer. The other two were waiting at "Ship to production?" since Friday: the `input` step runs on the agent, so a build waiting for approval keeps its executor. The controller\'s disk is also at 92%, because every build since 2023 is kept.',
  facts: [
    { label: 'Executors', value: '4, shared by 25 teams' },
    { label: 'Normal build', value: '~15 minutes, plus approval' },
    { label: 'Smoke test', value: 'Never returns when staging hangs' },
    { label: 'Disk', value: '92% full: no build is ever deleted' },
  ],
  goals: [
    'A hung build is aborted within an hour, freeing its executor',
    'Waiting for the release approval holds no executor',
    'An approved release still deploys; a rejected one does not',
  ],
  constraints: ['Keep the stage names', 'Deploy only after a person approves'],
  hints: [
    '`options { timeout(time: 1, unit: \'HOURS\') }` at the top of the pipeline aborts any build that runs longer.',
    'The `input` step inside `steps` runs on the agent. The stage-level `input { message \'...\' }` directive is evaluated before the stage takes an agent.',
    'With `agent any` at the top, the whole build holds an executor, also while it waits. Use `agent none` at the top and give each stage that runs commands its own agent.',
    '`options { buildDiscarder(logRotator(numToKeepStr: \'30\')) }` keeps only recent builds.',
  ],
  test: {
    project: 'route-planner',
    contexts: [
      { name: B.approved, note: 'Staging is healthy and a release manager approves', kind: 'branch', branch: 'main', input: 'approve' },
      { name: B.hung, note: 'Staging hangs: the smoke test never returns (simulated as 24 hours)', kind: 'branch', branch: 'main', mocks: [{ match: 'smoke.sh', exitCode: 0, duration: 24 * HOUR }] },
      { name: B.rejected, note: 'The release manager clicks Abort', kind: 'branch', branch: 'main', input: 'abort' },
    ],
  },
  checks: [
    {
      id: 'hung-aborted', title: 'A hung build is aborted within an hour', category: 'core',
      why: 'A build that never ends keeps its executor forever. With four executors, two hung builds halve the capacity of 25 teams.',
      hint: 'Add `options { timeout(time: 1, unit: \'HOURS\') }` to the pipeline.', concepts: ['timeout'],
      test: (ctx) => {
        const d = ctx.duration(B.hung);
        return { pass: d <= HOUR + 60 && ctx.result(B.hung) !== 'SUCCESS', detail: `${B.hung}: ${ctx.result(B.hung)} after ${ctx.fmtDur(d)}.` };
      },
    },
    {
      id: 'no-executor-wait', title: 'The approval waits without an executor', category: 'core',
      why: 'An approval can take a weekend. An `input` step on an agent keeps that agent busy all that time.',
      hint: 'Move the approval into a stage-level `input { }` directive, and use `agent none` at the top so nothing is held while it waits.', concepts: ['input', 'agent-none'],
      test: (ctx) => {
        const held = ctx.diag(/holds an executor/);
        const topAgent = ctx.model?.agent && ctx.model.agent.type !== 'none';
        const directive = /\binput\s*\{/.test(ctx.code);
        const ok = !held.length && directive && !topAgent;
        return { pass: ok, detail: held.length ? held[0].message : !directive ? 'No stage-level input directive.' : topAgent ? 'The pipeline-level agent holds an executor for the whole build, approval included.' : 'The approval waits without an agent.' };
      },
    },
    {
      id: 'approved-deploys', title: 'An approved release deploys', category: 'core',
      why: 'The release still has to go out.',
      hint: 'Keep the Deploy stage, after the approval.',
      test: (ctx) => ({ pass: ctx.result(B.approved) === 'SUCCESS' && ctx.ranCommand(B.approved, /deploy\.sh/).length > 0, detail: `${B.approved}: ${ctx.result(B.approved)}, Deploy ${ctx.status(B.approved, 'Deploy')}.` }),
    },
    {
      id: 'rejected-stops', title: 'A rejected release does not deploy', category: 'core',
      why: 'Abort has to mean abort.',
      hint: 'The approval has to come before the deploy command.', concepts: ['input'],
      test: (ctx) => ({ pass: !ctx.ranCommand(B.rejected, /deploy\.sh/).length && ctx.result(B.rejected) === 'ABORTED', detail: `${B.rejected}: ${ctx.result(B.rejected)}.` }),
    },
    {
      id: 'tested-first', title: 'Every build still builds and smoke-tests', category: 'core',
      why: 'The approval is only meaningful for a build that passed its smoke test.',
      hint: 'Keep Build and Smoke test, each with an agent.',
      test: (ctx) => ctx.ranCommand(B.approved, /make build/).length > 0 && ctx.ranCommand(B.approved, /smoke\.sh/).length > 0,
    },
    {
      id: 'discarder', title: 'Old builds are discarded', category: 'bonus',
      why: 'Every build keeps its log and artifacts on the controller. Without a limit the disk fills up, and a full disk stops Jenkins.',
      hint: 'Add `buildDiscarder(logRotator(numToKeepStr: \'30\'))` to the pipeline options.', concepts: ['build-discarder'],
      test: (ctx) => /buildDiscarder\s*\(/.test(ctx.code),
    },
  ],
  starter: `// Freightly route planner
pipeline {
    agent any

    stages {
        stage('Build') {
            steps {
                sh 'make build'
            }
        }
        stage('Smoke test') {
            steps {
                sh './smoke.sh staging'
            }
        }
        stage('Approve') {
            steps {
                input message: 'Ship to production?'
            }
        }
        stage('Deploy') {
            steps {
                sh './deploy.sh production'
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      '`agent none` at the top: the build holds no executor by itself. Build, Smoke test and Deploy each take one only while they run.',
      'The approval is a stage-level `input { }` directive on Deploy. Jenkins asks before taking an agent for the stage, so the wait costs nothing.',
      '`timeout(time: 1, unit: \'HOURS\')` aborts a build that runs longer, such as one stuck in the smoke test.',
      '`buildDiscarder(logRotator(numToKeepStr: \'30\'))` keeps the last 30 builds.',
    ],
    source: `// Freightly route planner
pipeline {
    agent none

    options {
        timeout(time: 1, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '30'))
    }

    stages {
        stage('Build') {
            agent { label 'linux' }
            steps {
                sh 'make build'
            }
        }
        stage('Smoke test') {
            agent { label 'linux' }
            steps {
                sh './smoke.sh staging'
            }
        }
        stage('Deploy') {
            agent { label 'linux' }
            input {
                message 'Ship to production?'
                ok 'Ship it'
            }
            steps {
                sh './deploy.sh production'
            }
        }
    }
}
`,
  },
};
