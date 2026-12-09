import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, simulate } from '../src/engine/engine.js';
import { normalizeContext } from '../src/engine/contexts.js';

const ctx = (extra = {}) => normalizeContext({ name: 'main', kind: 'branch', branch: 'main', ...extra });

/** Simulate `steps` inside one stage (wrapped in script { } unless `declarative`). */
function sim(steps, { mocks = [], head = '', declarative = false } = {}) {
  const src = `${head}\npipeline {\n agent any\n stages {\n  stage('S') {\n   steps {\n${declarative ? steps : `script {\n${steps}\n}`}\n   }\n  }\n }\n}`;
  const an = analyze(src);
  const errors = an.diagnostics.filter((d) => d.severity === 'error');
  assert.equal(errors.length, 0, `unexpected errors: ${errors.map((e) => e.message).join('; ')}`);
  const r = simulate(an, ctx({ mocks }));
  const echoes = r.log.filter((l) => l.kind === 'echo').map((l) => l.text);
  const err = r.log.filter((l) => l.kind === 'error' && !/^Finished/.test(l.text)).map((l) => l.text).pop();
  return { an, r, echoes, err, mocks: Object.fromEntries(r.autoMocks.map((m) => [`${m.kind}:${m.name}`, m])) };
}

test('credential bindings from plugins bind (and mask) their variables', () => {
  const { r, echoes, mocks } = sim(`
    withCredentials([aws(credentialsId: 'aws-prod', accessKeyVariable: 'AK', secretKeyVariable: 'SK'),
                     azureServicePrincipal('sp'), gitUsernamePassword(credentialsId: 'gh')]) {
      echo "\${env.AK}|\${env.AZURE_CLIENT_ID}|\${env.GIT_PASSWORD}|\${env.NOPE}"
    }`);
  assert.equal(r.result, 'SUCCESS');
  assert.deepEqual(echoes, ['****|****|****|null']);
  assert.deepEqual(mocks['binding:aws'].detail, 'AK, SK');
  assert.equal(mocks['binding:aws'].plugin, 'CloudBees AWS Credentials');
});

test('aws() binding without variable names uses the plugin defaults', () => {
  const { echoes } = sim(`withCredentials([aws(credentialsId: 'x')]) { echo "\${env.AWS_ACCESS_KEY_ID != null}" }`);
  assert.deepEqual(echoes, ['true']);
});

test('$class bindings and unknown binding steps bind their *Variable arguments', () => {
  const { echoes } = sim(`
    withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: 'aws', accessKeyVariable: 'A', secretKeyVariable: 'B'],
                     [$class: 'UsernamePasswordMultiBinding', credentialsId: 'u', usernameVariable: 'U', passwordVariable: 'P'],
                     someVendorSecret(credentialsId: 'v', tokenVariable: 'TOK')]) {
      echo "\${env.A}|\${env.B}|\${env.U}|\${env.P}|\${env.TOK}"
    }`);
  assert.deepEqual(echoes, ['****|****|****|****|****']);
});

test('a missing credential still fails for plugin bindings', () => {
  const an = analyze(`pipeline { agent any; stages { stage('S') { steps { withCredentials([aws(credentialsId: 'gone')]) { echo 'x' } } } } }`);
  const r = simulate(an, ctx({ missingCredentials: ['gone'] }));
  assert.equal(r.result, 'FAILURE');
  assert.match(r.firstError.message, /Could not find credentials entry with ID 'gone'/);
});

test('plugin steps are detected statically and mocked: their result can be read', () => {
  const { r, echoes, mocks, an } = sim(`
    def up = rtUpload(serverId: 'art', spec: '{}')
    echo "files: \${up.files.size()}"
    def scan = nexusPolicyEvaluation(iqApplication: 'shop')
    if (scan.policyAlerts.size() > 0) { error 'alerts' }
    echo 'clean'`);
  assert.equal(r.result, 'SUCCESS');
  assert.deepEqual(echoes, ['files: 0', 'clean']);
  assert.equal(mocks['plugin-step:rtUpload'].plugin, 'JFrog Artifactory');
  assert.ok(r.steps.some((s) => s.name === 'rtUpload' && s.mocked));
  assert.equal(r.warnings.filter((w) => /rtUpload/.test(w.message)).length, 0, 'a known plugin step is not an "unknown step"');
  const declarative = analyze(`pipeline { agent any; stages { stage('S') { steps { rtUpload serverId: 'x' } } } }`);
  const d = declarative.diagnostics.find((x) => /rtUpload/.test(x.message));
  assert.equal(d.severity, 'info');
  assert.match(d.message, /JFrog Artifactory/);
  void an;
});

test('a mock rule can fail an auto-mocked step or give it a JSON value', () => {
  let s = sim(`def r = rtUpload(spec: 'x')\necho "n=\${r.files}"`, { mocks: [{ match: 'rtUpload', stdout: '{"files": 3}' }] });
  assert.deepEqual(s.echoes, ['n=3']);
  s = sim(`rtUpload(spec: 'x')\necho 'after'`, { mocks: [{ match: 'rtUpload', exitCode: 1 }] });
  assert.equal(s.r.result, 'FAILURE');
  assert.deepEqual(s.echoes, []);
});

test('plugin block steps run their block and export their variables', () => {
  const { r, echoes } = sim(`
    withVault(vaultSecrets: [[path: 'secret/app', secretValues: [[envVar: 'DB_PASS', vaultKey: 'pw']]]]) { echo "\${env.DB_PASS}" }
    configFileProvider([configFile(fileId: 'maven-settings', variable: 'SETTINGS')]) { echo "\${env.SETTINGS != null}" }
    throttle(['deploy']) { echo 'inside' }`);
  assert.equal(r.result, 'SUCCESS');
  assert.deepEqual(echoes, ['****', 'true', 'inside']);
});

test('shared-library globals are stood in for; their calls can be mocked', () => {
  const head = "@Library('shared-lib') _";
  let s = sim(`utils.notify('hi')\ndef v = versioning.next()\necho "v=\${v}"\nbuildApp(name: 'x') { echo 'in block' }`, { head });
  assert.equal(s.r.result, 'SUCCESS');
  assert.deepEqual(s.echoes, ['v=<versioning.next()>', 'in block']);
  assert.ok(s.mocks['library:utils']);
  assert.ok(s.mocks['library-step:buildApp'], 'with @Library an unknown step is taken for a library step');
  assert.equal(s.r.warnings.find((w) => /buildApp/.test(w.message)).severity, 'info');
  assert.equal(s.r.warnings.find((w) => /"utils"/.test(w.message)).severity, 'info', 'with @Library it is expected');
  s = sim(`def v = versioning.next()\necho "v=\${v}"`, { head, mocks: [{ match: 'versioning.next', stdout: '2.0.0' }] });
  assert.deepEqual(s.echoes, ['v=2.0.0']);
  s = sim(`utils.deploy('prod')\necho 'after'`, { head, mocks: [{ match: 'utils.deploy prod', exitCode: 2 }] });
  assert.equal(s.r.result, 'FAILURE');
});

test('without @Library an unknown receiver is still mocked, with a warning; a bare unknown name is still an error', () => {
  let s = sim(`utils.notify('hi')\necho 'ok'`);
  assert.equal(s.r.result, 'SUCCESS');
  assert.equal(s.r.warnings.find((w) => /"utils"/.test(w.message)).severity, 'warning');
  s = sim(`echo "\${undefinedThing}"`);
  assert.equal(s.r.result, 'FAILURE');
  assert.match(s.err, /No such property: undefinedThing/);
  s = sim(`echo "\${GIT_COMMIT_X}"`);
  assert.match(s.err, /No such property: GIT_COMMIT_X/, 'an env-var-like name is not taken for a class');
});

test('library() and load() return stand-ins', () => {
  const { r, echoes } = sim(`
    def lib = library('my-lib@main')
    def helper = load 'ci/helper.groovy'
    helper.prepare()
    echo "\${lib.com.acme.Tools.version()}"`);
  assert.equal(r.result, 'SUCCESS');
  assert.equal(echoes.length, 1);
});

test('Java/Groovy classes: common ones behave, others are stood in for', () => {
  const { r, echoes, mocks } = sim(`
    import groovy.json.JsonOutput
    echo JsonOutput.toJson([a: 1, b: [2, 3]])
    echo UUID.randomUUID().toString()
    echo "\${java.time.LocalDate.now()}"
    echo new java.text.SimpleDateFormat('yyyyMMdd').format(new Date())
    echo new groovy.json.JsonBuilder([v: 1]).toString()
    echo URLEncoder.encode('feature/x y', 'UTF-8')
    echo String.format('%03d', 7)
    def t = new com.acme.Thing(1)
    t.go()
    echo "\${Integer.parseInt('41') + 1}"`);
  assert.equal(r.result, 'SUCCESS', r.log.map((l) => l.text).join('\n'));
  assert.deepEqual(echoes, ['{"a":1,"b":[2,3]}', '3f2b8c1e-4000-4a6d-9b1f-6c0e2d7a5b91', '2026-11-23', '20261123', '{"v":1}', 'feature%2Fx+y', '007', '42'].map((x, i) => (i === 1 ? echoes[1] : x)));
  assert.match(echoes[1], /^[0-9a-f-]{36}$/);
  assert.ok(mocks['class:Thing']);
});

test('Jenkins.instance is mocked with a sandbox warning', () => {
  const { r } = sim(`def j = Jenkins.instance\necho "\${j.getItemByFullName('x') != null}"`);
  assert.equal(r.result, 'SUCCESS');
  assert.ok(r.warnings.some((w) => /script approval/.test(w.message)));
});

test('plugin globals such as manager are stood in for', () => {
  const { r, mocks } = sim(`manager.addShortText('rc')\nmanager.buildUnstable()`);
  assert.equal(r.result, 'SUCCESS');
  assert.equal(mocks['global:manager'].plugin, 'Groovy Postbuild');
});

test('def x = step arg (command call as a value) parses', () => {
  const { r, echoes } = sim(`
    def vars = checkout scm
    def pkg = readJSON file: 'package.json'
    def out = sh script: 'git rev-parse --short HEAD', returnStdout: true
    echo "\${vars.GIT_COMMIT.size()} \${pkg.version} \${out.trim().size()}"`);
  assert.equal(r.result, 'SUCCESS');
  assert.deepEqual(echoes, ['40 1.4.0 7']);
});

test('shell commands whose output scripts parse get plausible output', () => {
  const { r, echoes } = sim(`
    def code = sh(script: "curl -s -o /dev/null -w '%{http_code}' https://x", returnStdout: true).trim()
    def lines = sh(script: 'wc -l < f.txt', returnStdout: true).trim().toInteger()
    def count = sh(script: 'git rev-list --count HEAD', returnStdout: true).trim().toInteger()
    def stamp = sh(script: 'date +%Y%m%d', returnStdout: true).trim()
    def epoch = sh(script: 'date +%s', returnStdout: true).trim().toLong()
    def ver = sh(script: 'jq -r .version package.json', returnStdout: true).trim()
    def acct = sh(script: 'aws sts get-caller-identity --query Account --output text', returnStdout: true).trim()
    def base = sh(script: 'git merge-base HEAD origin/main', returnStdout: true).trim()
    def dirty = sh(script: 'git status --porcelain', returnStdout: true).trim()
    echo "\${code} \${lines > 0} \${count} \${stamp} \${epoch > 0} \${ver} \${acct} \${base.size()} [\${dirty}]"`);
  assert.equal(r.result, 'SUCCESS', r.log.map((l) => l.text).join('\n'));
  assert.deepEqual(echoes, ['200 true 128 20261123 true 1.4.0 123456789012 40 []']);
});

test('sh echo expands variables and masks secrets', () => {
  const { r } = sim(`withCredentials([string(credentialsId: 't', variable: 'TOKEN')]) { sh 'echo token=$TOKEN unset=$NOPE' }`);
  const out = r.log.filter((l) => l.kind === 'out').map((l) => l.text);
  assert.ok(out.includes('token=**** unset='), out.join('|'));
});

test('iterating or converting a stand-in does not crash', () => {
  const { r, echoes } = sim(`
    def res = someVendorQuery(q: 'x')
    for (item in res) { error 'no items expected' }
    res.each { error 'no items expected' }
    echo "\${res.collect { it }.size()} \${res.toInteger()} \${res ? 'truthy' : 'falsy'}"`);
  assert.equal(r.result, 'SUCCESS', r.log.map((l) => l.text).join('\n'));
  assert.deepEqual(echoes, ['0 0 truthy']);
});
