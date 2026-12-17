// The learning path (path.html): one ordered course through everything PipeDraft has.
// Each step points at something that already exists and has its own "done" signal:
//   read     -> a Basics guide section (learn.html#id), marked as read on that page
//   scenario -> a practice scenario (play.html?s=id), done when passed
// tests/path.test.js checks that every id exists and that every guide section and scenario
// appears exactly once, so a new scenario fails the tests until it gets a place here.

export const PATH = [
  {
    id: 'orientation',
    title: 'Find your way around',
    summary: 'What a Jenkinsfile is, how a multibranch job builds every branch, PR and tag, and where builds actually run.',
    steps: [
      { kind: 'read', id: 'jenkinsfile' },
      { kind: 'read', id: 'multibranch' },
      { kind: 'read', id: 'steps' },
      { kind: 'read', id: 'agent' },
    ],
  },
  {
    id: 'conditions',
    title: 'Run the right stages',
    summary: 'Decide per build what runs: deploy from main only, release from tags only, and combine conditions without surprises.',
    steps: [
      { kind: 'read', id: 'when' },
      { kind: 'scenario', id: 'pr-deploys' },
      { kind: 'read', id: 'when-combine' },
      { kind: 'scenario', id: 'release-on-tag' },
    ],
  },
  {
    id: 'configure',
    title: 'Configure it safely',
    summary: 'Environment variables, build parameters and secrets: what each is for, and how secrets leak.',
    steps: [
      { kind: 'read', id: 'environment' },
      { kind: 'read', id: 'parameters' },
      { kind: 'read', id: 'credentials' },
      { kind: 'scenario', id: 'leaky-secrets' },
    ],
  },
  {
    id: 'results',
    title: 'Results you can trust',
    summary: 'A red build should mean something is broken, and a green one that nothing is. Reports, retries and timeouts.',
    steps: [
      { kind: 'read', id: 'post' },
      { kind: 'read', id: 'results' },
      { kind: 'read', id: 'retry-timeout' },
      { kind: 'scenario', id: 'flaky-tests' },
    ],
    milestone: { title: 'Ready for everyday pipelines', text: 'You can write a pipeline that builds every branch, deploys and releases only what it should, keeps its secrets, and reports honest results.' },
  },
  {
    id: 'flow',
    title: 'Fast, lean builds',
    summary: 'Free executors, build only what changed, and run independent work in parallel.',
    steps: [
      { kind: 'read', id: 'options' },
      { kind: 'read', id: 'input' },
      { kind: 'scenario', id: 'hung-builds' },
      { kind: 'read', id: 'changeset' },
      { kind: 'scenario', id: 'monorepo' },
      { kind: 'read', id: 'parallel' },
      { kind: 'scenario', id: 'parallel-tests' },
    ],
  },
  {
    id: 'beyond',
    title: 'Pipelines that work together',
    level: 'advanced',
    summary: 'One pipeline starting another, passing parameters across jobs, and the plugins and shared libraries real pipelines lean on.',
    steps: [
      { kind: 'read', id: 'downstream' },
      { kind: 'read', id: 'libraries' },
      { kind: 'scenario', id: 'prerelease-chain' },
    ],
    milestone: { title: 'Path complete', text: 'Every topic and scenario done. Take your own Jenkinsfile to the playground and see what it does for a PR, a tag and a failing test.' },
  },
];
