// Beginner/intermediate: credentials. A hard-coded password, a token interpolated by Groovy and echoed to the log.

const B = { main: 'Push to main' };

export default {
  id: 'leaky-secrets',
  title: 'Paylane: the registry password is in git',
  tagline: 'An auditor found a registry password in the Jenkinsfile and an API token printed in last month\'s build logs.',
  industry: 'Banking & Fintech',
  difficulty: 'beginner',
  estMinutes: 15,
  accent: '#38bdf8',
  concepts: ['credentials', 'string-interpolation', 'env-vars'],
  story: 'Paylane processes card payments, so its build pipeline is in scope for the PCI audit. The auditor found two problems. The container registry password is written into the Jenkinsfile, so everyone with read access to the repository has it. And the token for the deploy-notification API shows up in old build logs, because a debug `echo` printed it and the `curl` command was built with Groovy string interpolation. Both secrets already exist in the Jenkins credentials store: `registry-ci` (username and password) and `deploys-api-token` (secret text).',
  facts: [
    { label: 'Registry', value: 'registry.paylane.io, user "ci"' },
    { label: 'Credential: registry', value: 'registry-ci (username + password)' },
    { label: 'Credential: API token', value: 'deploys-api-token (secret text)' },
    { label: 'Audit', value: 'PCI DSS: no secrets in source or logs' },
  ],
  goals: [
    'No password or token is written in the Jenkinsfile',
    'No secret is passed through Groovy string interpolation',
    'No secret is printed to the build log',
    'The image is still pushed and the deploy API still notified',
  ],
  constraints: ['Use the existing credentials: registry-ci and deploys-api-token', 'Keep the stage names'],
  hints: [
    'Secrets belong in the Jenkins credentials store. `withCredentials([usernamePassword(credentialsId: \'registry-ci\', usernameVariable: \'REG_USER\', passwordVariable: \'REG_PASS\')]) { ... }` binds one to variables.',
    'In "double quotes" Groovy pastes the secret into the command before the shell sees it. In \'single quotes\' the shell reads `$REG_PASS` from the environment, and the secret never becomes part of the command text.',
    '`echo "token: ${API_TOKEN}"` prints the secret (Jenkins masks it, but it is still a leak in other tools). Remove the debug echo.',
    'Bonus: `echo $REG_PASS | docker login -u $REG_USER --password-stdin ...` keeps the password off the command line.',
  ],
  test: {
    project: 'payments',
    contexts: [{ name: B.main, note: 'A merge lands on main and is shipped', kind: 'branch', branch: 'main', changedFiles: ['src/Capture.java'] }],
  },
  checks: [
    {
      id: 'no-literal', title: 'No password or token written in the Jenkinsfile', category: 'core',
      why: 'Anyone who can read the repository, its forks and its history has a secret that is written in it.',
      hint: 'Remove the REGISTRY_PASSWORD literal and bind the `registry-ci` credential instead.', concepts: ['credentials'],
      test: (ctx) => {
        const literal = ctx.code.match(/\b\w*(PASSWORD|PASS|TOKEN|SECRET)\w*\s*=\s*(['"])(?!\s*\$)[^'"]+\2/i) || ctx.code.match(/S3cr3t/);
        return { pass: !literal, detail: literal ? `Found: ${literal[0]}` : 'No secret literal found.' };
      },
    },
    {
      id: 'no-interpolation', title: 'No secret goes through Groovy interpolation', category: 'core',
      why: 'With "double quotes" the secret becomes part of the command text, where it can end up in logs, process lists and error messages.',
      hint: 'Use single quotes for commands that use a secret: `sh \'curl -H "Authorization: Bearer $API_TOKEN" ...\'`.', concepts: ['string-interpolation'],
      test: (ctx) => {
        const w = ctx.warned(B.main, /Groovy String interpolation/);
        return { pass: !w.length, detail: w.length ? w[0].message : 'No insecure interpolation warning.' };
      },
    },
    {
      id: 'not-echoed', title: 'No secret is printed to the log', category: 'core',
      why: 'Masking is a safety net: a secret printed in a different encoding, or copied from the log by a tool, is not masked.',
      hint: 'Remove the debug `echo` of the token.', concepts: ['credentials'],
      test: (ctx) => {
        const leaks = ctx.steps(B.main).filter((s) => s.name === 'echo' && /\*\*\*\*/.test(s.label));
        return { pass: !leaks.length, detail: leaks.length ? `echo prints a secret: ${leaks[0].label}` : 'No echo prints a secret.' };
      },
    },
    {
      id: 'from-store', title: 'Both secrets come from the credentials store', category: 'core',
      why: 'The store keeps secrets encrypted, audited and rotatable without touching the pipeline.',
      hint: 'Use `credentials(\'deploys-api-token\')` or withCredentials for the token, and usernamePassword(credentialsId: \'registry-ci\', ...) for the registry.', concepts: ['credentials'],
      test: (ctx) => {
        const reg = /registry-ci/.test(ctx.code);
        const api = /deploys-api-token/.test(ctx.code);
        return { pass: reg && api, detail: [reg ? '' : 'registry-ci is not used', api ? '' : 'deploys-api-token is not used'].filter(Boolean).join('; ') || 'Both credentials are bound from the store.' };
      },
    },
    {
      id: 'still-ships', title: 'The image is pushed and the deploy API notified', category: 'core',
      why: 'Fixing the audit findings must not stop the release.',
      hint: 'Keep `docker login`, `docker push` and the `curl` to the deploys API.',
      test: (ctx) => {
        const need = [['docker login', /docker\s+login/], ['docker push', /docker\s+push/], ['curl to the deploys API', /curl[^\n]*deploys/]];
        const missing = need.filter(([, re]) => !ctx.ranCommand(B.main, re).length).map(([n]) => n);
        return { pass: !missing.length && ctx.result(B.main) === 'SUCCESS', detail: missing.length ? `Not run: ${missing.join(', ')}.` : `Build ${ctx.result(B.main)}.` };
      },
    },
    {
      id: 'stdin', title: 'The password stays off the command line', category: 'bonus',
      why: '`docker login -p` puts the password in the process list of the agent, where other jobs on the same machine can read it.',
      hint: 'Pipe it in: `echo $REG_PASS | docker login -u $REG_USER --password-stdin registry.paylane.io`.',
      test: (ctx) => ctx.ranCommand(B.main, /--password-stdin/).length > 0 && !ctx.ranCommand(B.main, /docker\s+login[^\n|]*\s-p\s/).length,
    },
  ],
  starter: `// Paylane payments service
pipeline {
    agent any

    environment {
        REGISTRY_PASSWORD = 'S3cr3t-Pa55'
        API_TOKEN = credentials('deploys-api-token')
    }

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
            }
        }
        stage('Publish image') {
            steps {
                sh "docker login -u ci -p \${REGISTRY_PASSWORD} registry.paylane.io"
                sh 'docker push registry.paylane.io/payments:\${BUILD_NUMBER}'
            }
        }
        stage('Notify deploys API') {
            steps {
                echo "Using token \${API_TOKEN}"
                sh "curl -fsS -X POST -H 'Authorization: Bearer \${API_TOKEN}' https://deploys.paylane.io/api/deploys"
            }
        }
    }
}
`,
  reference: {
    walkthrough: [
      'Removed the REGISTRY_PASSWORD literal. The registry login binds the `registry-ci` credential with withCredentials, only for the stage that needs it.',
      'The login reads the password from stdin (`--password-stdin`), so it never appears on a command line.',
      'Every command that uses a secret is in single quotes: the shell expands `$REG_PASS` and `$API_TOKEN`, Groovy never sees them.',
      'The debug echo of the token is gone.',
    ],
    source: `// Paylane payments service
pipeline {
    agent any

    environment {
        API_TOKEN = credentials('deploys-api-token')
    }

    stages {
        stage('Build') {
            steps {
                sh './gradlew assemble'
            }
        }
        stage('Publish image') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'registry-ci', usernameVariable: 'REG_USER', passwordVariable: 'REG_PASS')]) {
                    sh 'echo $REG_PASS | docker login -u $REG_USER --password-stdin registry.paylane.io'
                }
                sh 'docker push registry.paylane.io/payments:$BUILD_NUMBER'
            }
        }
        stage('Notify deploys API') {
            steps {
                sh 'curl -fsS -X POST -H "Authorization: Bearer $API_TOKEN" https://deploys.paylane.io/api/deploys'
            }
        }
    }
}
`,
  },
};
