// Auto-mocks: what a Jenkinsfile depends on beyond Jenkins core (plugin steps,
// credential bindings, shared-library globals, Java/Groovy classes) is
// recognised here and stood in for on the fly, so a dry run keeps going where
// the real dependency is missing. Every stand-in is recorded, and a mock rule
// in the run context can still make it fail or return a value.

import { GClosure, GError, StepFailure, toStr, isMap } from './interp.js';

// ------------------------------------------------------------------ catalogs

/** Steps from popular plugins, by step name: the plugin that provides it and what kind of step it is. */
const P = (plugin, kind, names) => names.split(/\s+/).filter(Boolean).map((n) => [n, { plugin, kind }]);
export const PLUGIN_STEPS = new Map([
  ...P('JFrog Artifactory', 'publish', 'rtUpload rtDownload rtPublishBuildInfo rtBuildInfo rtServer rtMavenRun rtMavenResolver rtMavenDeployer rtGradleRun rtGradleResolver rtGradleDeployer rtNpmInstall rtNpmPublish rtNpmResolver rtNpmDeployer rtDockerPush rtPromote rtAddInteractivePromotion rtCollectIssues jf artifactoryUpload artifactoryDownload'),
  ...P('Nexus', 'publish', 'nexusPublisher nexusPolicyEvaluation nexusArtifactUploader'),
  ...P('Pipeline: AWS Steps', 'deploy', 's3Upload s3Download s3Delete s3DoesObjectExist s3FindFiles s3Copy s3PresignURL cfnUpdate cfnDelete cfnDescribe cfnValidate cfnExports cfnUpdateStackSet ecrLogin ecrListImages ecrDeleteImages ecrSetRepositoryPolicy awsIdentity invokeLambda deployLambda lambdaVersionCleanup snsPublish createDeployment awaitDeploymentCompletion ebCreateApplicationVersion ebCreateConfigurationTemplate ebSwapEnvironmentCNAMEs ebWaitOnEnvironmentStatus setAccountAlias listAWSAccounts updateIdP elbRegisterInstance elbDeregisterInstance elbIsInstanceRegistered elbIsInstanceDeregistered'),
  ...P('AWS CodeBuild', 'deploy', 'awsCodeBuild'),
  ...P('Azure', 'deploy', 'azureCLI azureWebAppPublish azureFunctionAppPublish azureUpload azureDownload acsDeploy aksDeploy azureVMSSUpdate azureVMSSUpdateInstances'),
  ...P('Google Cloud', 'deploy', 'googleStorageUpload googleStorageDownload googleStorageBuildLogUpload step_gcs'),
  ...P('Kubernetes CLI', 'deploy', 'kubernetesApply'),
  ...P('SSH Pipeline Steps', 'deploy', 'sshCommand sshScript sshPut sshGet sshRemove'),
  ...P('Publish Over SSH', 'deploy', 'sshPublisher sshPublisherDesc sshTransfer'),
  ...P('Publish Over FTP', 'deploy', 'ftpPublisher'),
  ...P('Ansible', 'deploy', 'ansiblePlaybook ansibleVault ansibleAdhoc'),
  ...P('Terraform', 'deploy', 'terraform'),
  ...P('OpenShift Client', 'deploy', 'openshiftBuild openshiftDeploy openshiftVerifyDeployment openshiftScale openshiftTag'),
  ...P('SonarQube Scanner', 'publish', 'sonarQube'),
  ...P('OWASP Dependency-Check', 'publish', 'dependencyCheck dependencyCheckPublisher dependencyCheckAnalyzer'),
  ...P('Snyk Security', 'publish', 'snykSecurity'),
  ...P('Anchore Container Image Scanner', 'publish', 'anchore'),
  ...P('Trivy / Aqua', 'publish', 'aqua trivy'),
  ...P('Code Coverage API', 'publish', 'publishCoverage recordCoverage discoverGitReferenceBuild'),
  ...P('xUnit', 'publish', 'xunit nunit mstest'),
  ...P('Performance', 'publish', 'perfReport'),
  ...P('Gatling', 'publish', 'gatlingArchive'),
  ...P('Allure', 'publish', 'allure'),
  ...P('Cucumber Reports', 'publish', 'cucumber'),
  ...P('Warnings Next Generation', 'publish', 'scanForIssues publishIssues'),
  ...P('Copy Artifact', 'publish', 'copyArtifacts'),
  ...P('Jenkins core', 'publish', 'fingerprint unarchive'),
  ...P('Build Name and Description Setter', 'publish', 'buildName buildDescription'),
  ...P('Groovy Postbuild', 'publish', 'createSummary removeBadges'),
  ...P('Jira', 'notify', 'jiraComment jiraSendBuildInfo jiraSendDeploymentInfo jiraIssueSelector jiraNewIssue jiraEditIssue jiraGetIssue jiraTransitionIssue jiraAddComment jiraJqlSearch jiraUploadAttachment'),
  ...P('Slack', 'notify', 'slackUploadFile slackUserIdFromEmail slackUserIdsFromCommitters'),
  ...P('Microsoft Teams', 'notify', 'office365ConnectorSend'),
  ...P('Mattermost', 'notify', 'mattermostSend'),
  ...P('Discord', 'notify', 'discordSend'),
  ...P('Telegram', 'notify', 'telegramSend'),
  ...P('Google Chat', 'notify', 'googlechatnotification'),
  ...P('Rocket.Chat', 'notify', 'rocketSend'),
  ...P('Email Extension', 'notify', 'emailextrecipients'),
  ...P('GitHub', 'notify', 'setGitHubPullRequestStatus githubPRComment githubPRStatusPublisher githubPRAddLabels githubPRRemoveLabels'),
  ...P('Bitbucket', 'notify', 'bitbucketStatusNotify'),
  ...P('Gerrit', 'notify', 'gerritReview gerritComment gerritCheck'),
  ...P('Git', 'scm', 'scmGit gitChangelog'),
  ...P('Pipeline Utility Steps', 'value', 'readCSV writeCSV readManifest sha256 compareVersions nodesByLabel tar untar prependToFile verifySha1 verifySha256'),
  ...P('Pipeline: Basic Steps', 'value', 'waitUntil'),
  ...P('Throttle Concurrent Builds', 'wrapper', 'throttle'),
  ...P('Lockable Resources', 'wrapper', 'lockableResource'),
  ...P('Config File Provider', 'wrapper', 'configFileProvider'),
  ...P('Config File Provider', 'value', 'configFile'),
  ...P('HashiCorp Vault', 'wrapper', 'withVault'),
  ...P('Conjur', 'wrapper', 'withConjur'),
  ...P('Pipeline Maven Integration', 'wrapper', 'withMaven'),
  ...P('NodeJS', 'wrapper', 'nodejs withNPM'),
  ...P('Pyenv Pipeline', 'wrapper', 'withPythonEnv'),
  ...P('Ant', 'wrapper', 'withAnt'),
  ...P('.NET SDK', 'wrapper', 'withDotNet dotnetBuild dotnetTest dotnetPublish dotnetRestore dotnetPack'),
  ...P('MSBuild', 'wrapper', 'msbuild'),
  ...P('Xvfb', 'wrapper', 'xvfb wrap'),
  ...P('Build Timeout', 'wrapper', 'timeoutWrapper'),
  ...P('Kubernetes', 'wrapper', 'containerLog'),
  ...P('Docker Pipeline', 'wrapper', 'withDockerServer dockerFingerprintFrom dockerNode'),
  ...P('Credentials Binding', 'wrapper', 'withVaultToken'),
]);

/**
 * Credential bindings for withCredentials, by step name or `$class`:
 * the named arguments that hold variable names, with their defaults.
 */
export const CREDENTIAL_BINDINGS = {
  aws: { plugin: 'CloudBees AWS Credentials', vars: { accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY', roleSessionNameVariable: null } },
  AmazonWebServicesCredentialsBinding: { alias: 'aws' },
  azureServicePrincipal: { plugin: 'Azure Credentials', vars: { subscriptionIdVariable: 'AZURE_SUBSCRIPTION_ID', clientIdVariable: 'AZURE_CLIENT_ID', clientSecretVariable: 'AZURE_CLIENT_SECRET', tenantIdVariable: 'AZURE_TENANT_ID' } },
  AzureCredentialsBinding: { alias: 'azureServicePrincipal' },
  azureStorage: { plugin: 'Azure Credentials', vars: { storageAccountNameVariable: 'AZURE_STORAGE_ACCOUNT_NAME', storageAccountKeyVariable: 'AZURE_STORAGE_ACCOUNT_KEY', blobEndpointUrlVariable: null } },
  gitUsernamePassword: { plugin: 'Git', vars: { usernameVariable: 'GIT_USERNAME', passwordVariable: 'GIT_PASSWORD' }, fixed: true },
  gitSshPrivateKey: { plugin: 'Git', vars: { keyFileVariable: 'GIT_SSH_KEY' } },
  dockerCert: { plugin: 'Docker Commons', vars: { variable: 'DOCKER_CERT_PATH' } },
  DockerServerCredentialsBinding: { alias: 'dockerCert' },
  kubeconfigFile: { plugin: 'Kubernetes CLI', vars: { variable: 'KUBECONFIG' } },
  kubeconfigContent: { plugin: 'Kubernetes CLI', vars: { variable: 'KUBECONFIG_CONTENT' } },
  vaultString: { plugin: 'HashiCorp Vault', vars: { variable: null } },
  vaultFile: { plugin: 'HashiCorp Vault', vars: { variable: null } },
  VaultTokenCredentialBinding: { plugin: 'HashiCorp Vault', vars: { tokenVariable: 'VAULT_TOKEN', addrVariable: 'VAULT_ADDR' } },
  conjurSecretCredential: { plugin: 'Conjur', vars: { variable: null } },
  zip: { plugin: 'Credentials Binding', vars: { variable: null }, needsCredentialsId: true },
  UsernamePasswordMultiBinding: { plugin: 'Credentials Binding', vars: { usernameVariable: null, passwordVariable: null } },
  UsernamePasswordBinding: { plugin: 'Credentials Binding', vars: { variable: null } },
  StringBinding: { plugin: 'Credentials Binding', vars: { variable: null } },
  FileBinding: { plugin: 'Credentials Binding', vars: { variable: null } },
  ZipFileBinding: { plugin: 'Credentials Binding', vars: { variable: null } },
  SSHUserPrivateKeyBinding: { plugin: 'Credentials Binding', vars: { keyFileVariable: null, usernameVariable: null, passphraseVariable: null } },
  CertificateMultiBinding: { plugin: 'Credentials Binding', vars: { keystoreVariable: null, passwordVariable: null, aliasVariable: null } },
};

export function bindingSpec(name) {
  let spec = CREDENTIAL_BINDINGS[name];
  if (spec && spec.alias) spec = CREDENTIAL_BINDINGS[spec.alias];
  return spec || null;
}

/** Variable names a binding sets: named `*Variable` arguments, else the binding's defaults. */
export function bindingVarNames(spec, named) {
  const out = [];
  const keys = new Set([...Object.keys(spec?.vars || {}), ...Object.keys(named).filter((k) => /(^v|V)ariable$/.test(k))]);
  for (const k of keys) {
    const v = named[k] ?? spec?.vars?.[k];
    if (v != null && v !== '') out.push(String(v));
  }
  return out;
}

/** Globals contributed by plugins (not steps): name → plugin. */
export const PLUGIN_GLOBALS = {
  manager: 'Groovy Postbuild',
  openshift: 'OpenShift Client',
  pullRequest: 'Pipeline: GitHub',
  githubNotify: 'GitHub Branch Source',
  Artifactory: 'JFrog Artifactory',
  jira: 'Jira',
  kubernetes: 'Kubernetes',
  jenkins: 'Jenkins core',
};

/** Roots of fully qualified class names (`java.time.LocalDate.now()`). */
export const PACKAGE_ROOTS = new Set(['java', 'javax', 'groovy', 'hudson', 'jenkins', 'org', 'com', 'io', 'net', 'groovyx']);

const ALL_CAPS_CLASSES = new Set(['UUID', 'URI', 'URL']);
/** Looks like a class name: `JsonOutput`, `URLEncoder`, `UUID` — not an env var like `GIT_COMMIT`. */
export const isClassName = (name) => ALL_CAPS_CLASSES.has(name) || (/^[A-Z]/.test(name) && /[a-z]/.test(name) && !name.includes('_'));

/**
 * Variables a plugin's block step sets for its block: `withVault` exports its
 * secrets, `configFileProvider` the paths of the files it provides.
 * Returns { name: { secret: true } | { value } }.
 */
export function wrapperEnv(name, args, named) {
  const out = {};
  if (name === 'withVault') {
    for (const sec of asList(named.vaultSecrets)) {
      for (const v of asList(sec?.secretValues)) if (v && v.envVar) out[toStr(v.envVar)] = { secret: true };
    }
  } else if (name === 'withConjur') {
    for (const b of asList(args[0])) if (b?.__mock?.named?.variable) out[toStr(b.__mock.named.variable)] = { secret: true };
  } else if (name === 'configFileProvider') {
    asList(args[0]).forEach((f, i) => {
      const n = f?.__mock?.named ?? (isMap(f) ? f : null);
      if (n && n.variable) out[toStr(n.variable)] = { value: `/home/jenkins/workspace@tmp/config${(i + 1) * 1371}tmp` };
    });
  } else if (name === 'withPythonEnv') {
    out.VIRTUAL_ENV = { value: '/home/jenkins/workspace/.pyenv-python3' };
  } else if (name === 'nodejs' || name === 'withNPM') {
    if (named.configId || named.npmrcConfig) out.NPM_CONFIG_USERCONFIG = { value: '/home/jenkins/workspace@tmp/npmrc' };
  }
  return out;
}

const asList = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

// ------------------------------------------------------------------ fixed values

const NOW_MS = Date.UTC(2026, 10, 23, 10); // 2026-11-23T10:00:00Z, the simulator's clock
const pad = (n, w = 2) => String(n).padStart(w, '0');
const NOW = new Date(NOW_MS);

/** Format the simulator's "now" with a Java SimpleDateFormat / strftime-like pattern. */
export function formatNow(pattern, style = 'java') {
  const d = NOW;
  const parts = {
    yyyy: d.getUTCFullYear(), yy: pad(d.getUTCFullYear() % 100), MM: pad(d.getUTCMonth() + 1), dd: pad(d.getUTCDate()),
    HH: pad(d.getUTCHours()), mm: pad(d.getUTCMinutes()), ss: pad(d.getUTCSeconds()), SSS: '000',
  };
  if (style === 'strftime') {
    const map = { Y: parts.yyyy, y: parts.yy, m: parts.MM, d: parts.dd, H: parts.HH, M: parts.mm, S: parts.ss, s: String(Math.floor(NOW_MS / 1000)), F: `${parts.yyyy}-${parts.MM}-${parts.dd}`, T: `${parts.HH}:${parts.mm}:${parts.ss}`, j: '327', u: '1', V: '48', Z: 'UTC', z: '+0000', N: '000000000' };
    return String(pattern).replace(/%([A-Za-z%])/g, (m, c) => (c === '%' ? '%' : map[c] ?? m));
  }
  return String(pattern).replace(/yyyy|yy|MM|dd|HH|mm|ss|SSS/g, (k) => parts[k]).replace(/'([^']*)'/g, '$1');
}

const isoDate = () => formatNow('yyyy-MM-dd');
const isoDateTime = () => `${formatNow("yyyy-MM-dd'T'HH:mm:ss")}`;
let uuidSeq = 0;
const uuid = () => `3f2b8c1e-${pad(4000 + (uuidSeq++ % 1000), 4)}-4a6d-9b1f-6c0e2d7a5b91`;

function jsonOf(v) {
  if (v == null) return null;
  if (Array.isArray(v)) return v.map(jsonOf);
  if (typeof v === 'object' && !v.__special && isMap(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, jsonOf(x)]));
  if (typeof v === 'object') return toStr(v);
  return v;
}

/** Parse a mock rule's stdout into a value: JSON when it is JSON, else the text. */
export function mockValue(stdout) {
  const t = String(stdout).trim();
  if (/^[[{]/.test(t)) { try { return JSON.parse(t); } catch { /* not JSON */ } }
  return stdout;
}

// ------------------------------------------------------------------ the stand-in

/**
 * A stand-in for something the simulator does not have: any property is
 * another stand-in, any method call is recorded as a mocked step (a mock rule
 * matching "label.method args" can fail it or give it a value), a closure
 * argument runs, and conversions give neutral values (0, true, empty).
 *
 *   run    – the Run, for mock rules, the log and the step list
 *   label  – how it reads in the log: "utils", "rtServer(...)", "JsonOutput"
 *   source – what it stands in for, for the auto-mock summary
 */
export function makeStub(run, label, source = {}) {
  const props = Object.create(null);
  const stub = {
    __special: `mock:${label}`,
    __mock: { label, ...source },
    __str: () => `<${label}>`,
    __iter: () => [],
    __getProp: (name) => {
      if (name in props) return props[name];
      if (name === 'class') return { __special: 'java.lang.Class', name: label, simpleName: label.split('.').pop(), __str: () => `class ${label}` };
      if (name === 'size' || name === 'length') return 0;
      if (name === 'empty') return true;
      return makeStub(run, `${label}.${name}`, { ...source, child: true });
    },
    __setProp: (name, v) => { props[name] = v; },
    __call: (m, args, node) => {
      switch (m) {
        case 'toString': return stub.__str();
        case 'toInteger': case 'toLong': case 'intValue': case 'longValue': case 'size': case 'length': case 'count': return 0;
        case 'toDouble': case 'toFloat': case 'doubleValue': return 0;
        case 'toBoolean': case 'booleanValue': case 'asBoolean': return true;
        case 'isEmpty': return true;
        case 'each': case 'eachWithIndex': case 'reverseEach': return stub;
        case 'collect': case 'findAll': case 'grep': case 'toList': case 'sort': case 'unique': case 'flatten': case 'keySet': case 'values': case 'split': case 'tokenize': case 'readLines': return [];
        case 'collectEntries': return {};
        case 'find': case 'getAt': return null;
        case 'any': case 'contains': case 'containsKey': case 'startsWith': case 'endsWith': case 'matches': return false;
        case 'every': return true;
        case 'trim': case 'toLowerCase': case 'toUpperCase': case 'stripIndent': case 'stripMargin': return stub;
        case 'equals': return args[0] === stub;
        case 'hashCode': return 0;
        case 'getClass': return stub.__getProp('class');
        default: break;
      }
      if (/^get[A-Z]/.test(m) && args.length === 0) return stub.__getProp(m[3].toLowerCase() + m.slice(4));
      if (/^set[A-Z]/.test(m) && args.length === 1) { props[m[3].toLowerCase() + m.slice(4)] = args[0]; return null; }
      return callStub(run, stub, label, m, args, node, source);
    },
  };
  return stub;
}

function callStub(run, stub, label, m, args, node, source) {
  const cl = args.find((x) => x instanceof GClosure);
  const plain = args.filter((x) => !(x instanceof GClosure));
  const shown = plain.map((x) => (isMap(x) ? Object.entries(x).map(([k, v]) => `${k}: ${toStr(v)}`).join(', ') : toStr(x))).join(', ');
  const name = `${label}.${m}`;
  run.pl(name);
  const mk = run.mockFor(`${name} ${shown}`.trim());
  const rec = run.record(m, node, `${name}(${shown.slice(0, 80)})`, { mocked: true, kind: 'mock', mockRule: mk.rule });
  // a call on a step's result is not another call of that step
  const kind = source.kind || 'library';
  run.noteAutoMock(kind, source.root || label.split(/[.(]/)[0], node, { ...source, ref: /step$/.test(kind) });
  if (mk.exitCode) {
    rec.status = 'failed';
    throw new StepFailure(`${name} failed (mocked exit code ${mk.exitCode})`, 'FAILURE', 'hudson.AbortException', { node });
  }
  if (mk.stdout != null) {
    run.out(String(mk.stdout));
    return mockValue(mk.stdout);
  }
  if (cl) return cl.call(plain.length ? stub : undefined);
  return makeStub(run, `${name}()`, { ...source, child: true });
}

// ------------------------------------------------------------------ classes

/** Real-enough static members of classes Jenkinsfiles use a lot. Unknown members fall back to a stand-in. */
function knownClass(run, name) {
  switch (name) {
    case 'JsonOutput': return {
      toJson: (v) => JSON.stringify(jsonOf(v)),
      prettyPrint: (s) => { try { return JSON.stringify(JSON.parse(toStr(s)), null, 4); } catch { return toStr(s); } },
    };
    case 'UUID': return { randomUUID: () => ({ __special: 'java.util.UUID', __str: uuid, toString: uuid }) };
    case 'System': return {
      currentTimeMillis: () => NOW_MS, nanoTime: () => NOW_MS * 1e6,
      getenv: (k) => (k == null ? run.env.all() : run.env.get(toStr(k)) ?? null),
      getProperty: (k) => ({ 'user.name': 'jenkins', 'os.name': 'Linux', 'java.version': '17.0.12', 'line.separator': '\n', 'file.separator': '/' }[toStr(k)] ?? null),
      lineSeparator: () => '\n',
    };
    case 'Math': return {
      max: Math.max, min: Math.min, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, pow: Math.pow, sqrt: Math.sqrt,
      random: () => 0.42,
    };
    case 'Integer': case 'Long': case 'Short': return {
      parseInt: (s) => parseIntStrict(s), parseLong: (s) => parseIntStrict(s), valueOf: (s) => parseIntStrict(s), toString: (n) => toStr(n),
      MAX_VALUE: 2147483647, MIN_VALUE: -2147483648,
    };
    case 'Double': case 'Float': return { parseDouble: (s) => Number(toStr(s)), parseFloat: (s) => Number(toStr(s)), valueOf: (s) => Number(toStr(s)) };
    case 'Boolean': return { parseBoolean: (s) => toStr(s).toLowerCase() === 'true', valueOf: (s) => toStr(s).toLowerCase() === 'true', TRUE: true, FALSE: false };
    case 'String': return { valueOf: (v) => toStr(v), format: (f, ...a) => javaFormat(toStr(f), a), join: (sep, ...a) => (Array.isArray(a[0]) ? a[0] : a).map(toStr).join(toStr(sep)) };
    case 'URLEncoder': return { encode: (s) => encodeURIComponent(toStr(s)).replace(/%20/g, '+') };
    case 'URLDecoder': return { decode: (s) => decodeURIComponent(toStr(s).replace(/\+/g, ' ')) };
    case 'Base64': return {
      getEncoder: () => ({ __special: 'java.util.Base64$Encoder', encodeToString: (b) => btoa(unescape(encodeURIComponent(toStr(b)))) }),
      getDecoder: () => ({ __special: 'java.util.Base64$Decoder', decode: (s) => { try { return decodeURIComponent(escape(atob(toStr(s)))); } catch { return ''; } } }),
    };
    case 'LocalDate': return { now: () => dateValue(isoDate()), parse: (s) => dateValue(toStr(s)) };
    case 'LocalDateTime': case 'ZonedDateTime': case 'OffsetDateTime': return { now: () => dateValue(isoDateTime()), parse: (s) => dateValue(toStr(s)) };
    case 'Instant': return { now: () => dateValue(`${isoDateTime()}Z`), ofEpochMilli: () => dateValue(`${isoDateTime()}Z`) };
    case 'DateTimeFormatter': return { ofPattern: (p) => ({ __special: 'java.time.format.DateTimeFormatter', format: () => formatNow(toStr(p)) }), ISO_LOCAL_DATE: { __special: 'java.time.format.DateTimeFormatter', format: () => isoDate() } };
    case 'TimeUnit': return Object.fromEntries(['SECONDS', 'MINUTES', 'HOURS', 'DAYS', 'MILLISECONDS'].map((u) => [u, { __special: 'java.util.concurrent.TimeUnit', __str: () => u, sleep: () => null }]));
    case 'Thread': return { sleep: () => null, currentThread: () => ({ __special: 'java.lang.Thread', getName: () => 'Executor #0' }) };
    case 'Result': return Object.fromEntries(['SUCCESS', 'UNSTABLE', 'FAILURE', 'NOT_BUILT', 'ABORTED'].map((r) => [r, r]));
    default: return null;
  }
}

function parseIntStrict(s) {
  const t = toStr(s).trim();
  if (!/^[-+]?\d+$/.test(t)) throw new GError('java.lang.NumberFormatException', `For input string: "${t}"`);
  return parseInt(t, 10);
}

function javaFormat(f, args) {
  let i = 0;
  return f.replace(/%(-?\d*)(\.\d+)?([sdfx%n])/g, (m, w, p, c) => {
    if (c === '%') return '%';
    if (c === 'n') return '\n';
    const v = args[i++];
    let s = c === 'd' ? String(Math.trunc(Number(v))) : c === 'f' ? Number(v).toFixed(p ? Number(p.slice(1)) : 6) : c === 'x' ? Number(v).toString(16) : toStr(v);
    const width = Math.abs(Number(w) || 0);
    if (width > s.length) s = w.startsWith('-') ? s.padEnd(width) : s.padStart(width, w.startsWith('0') ? '0' : ' ');
    return s;
  });
}

function dateValue(text) {
  return {
    __special: 'java.time.Temporal',
    __str: () => text,
    format: (fmt) => (fmt && fmt.format ? fmt.format() : text),
    toString: () => text,
    getYear: () => Number(text.slice(0, 4)),
    plusDays: () => dateValue(text), minusDays: () => dateValue(text),
    toEpochMilli: () => NOW_MS, getEpochSecond: () => Math.floor(NOW_MS / 1000),
  };
}

/**
 * A class referenced by name (`JsonOutput.toJson(x)`, `Jenkins.instance`):
 * known members behave, anything else is a stand-in.
 */
export function classRef(run, name, node) {
  const simple = name.split('.').pop();
  const known = knownClass(run, simple);
  const stub = makeStub(run, simple, { kind: 'class', root: simple, fqcn: name });
  if (simple === 'Jenkins' || simple === 'Hudson') {
    run.warnOnce(`class:${simple}`, `${simple}.instance is not allowed in the Groovy sandbox without script approval; it was mocked here`, node,
      'In Jenkins this throws RejectedAccessException until an administrator approves it under Manage Jenkins › In-process Script Approval.');
  }
  if (!known) {
    run.noteAutoMock('class', simple, node, { fqcn: name, ref: true });
    return stub;
  }
  return {
    __special: `java.lang.Class:${name}`,
    __str: () => `class ${name}`,
    __getProp: (p) => (Object.prototype.hasOwnProperty.call(known, p) && typeof known[p] !== 'function' ? known[p] : stub.__getProp(p)),
    __call: (m, args, n) => {
      if (Object.prototype.hasOwnProperty.call(known, m) && typeof known[m] === 'function') return known[m](...args);
      return stub.__call(m, args, n);
    },
  };
}

/** `java.time` → a package: its properties lead to sub-packages, then to a class. */
export function packageRef(run, path, node) {
  return {
    __special: `package:${path}`,
    __str: () => path,
    __getProp: (p) => (isClassName(p) ? classRef(run, `${path}.${p}`, node) : packageRef(run, `${path}.${p}`, node)),
    __call: (m, args, n) => makeStub(run, path, { kind: 'class', root: path }).__call(m, args, n),
  };
}

/** `new X(...)` for a class the interpreter does not implement. */
export function construct(run, cls, args, node) {
  const simple = cls.split('.').pop();
  switch (simple) {
    case 'JsonBuilder': {
      let content = args.length ? jsonOf(args[0]) : null;
      const b = { __special: 'groovy.json.JsonBuilder', __str: () => JSON.stringify(content), toString: () => JSON.stringify(content), toPrettyString: () => JSON.stringify(content, null, 4), call: (v) => { content = jsonOf(v); return b; } };
      return b;
    }
    case 'SimpleDateFormat': {
      const p = args.length ? toStr(args[0]) : "yyyy-MM-dd'T'HH:mm:ss";
      return { __special: 'java.text.SimpleDateFormat', format: () => formatNow(p), parse: () => ({ __special: 'java.util.Date', __str: () => isoDateTime(), getTime: () => NOW_MS }) };
    }
    case 'Random': return { __special: 'java.util.Random', nextInt: (n) => (n ? Math.min(4, Number(n) - 1) : 4), nextBoolean: () => true, nextDouble: () => 0.42 };
    case 'URL': case 'URI': {
      const u = args.length ? toStr(args[0]) : '';
      let parsed = null;
      try { parsed = new URL(u); } catch { /* keep null */ }
      return { __special: `java.net.${simple}`, __str: () => u, toString: () => u, getHost: () => parsed?.hostname ?? '', getPath: () => parsed?.pathname ?? '', getProtocol: () => parsed?.protocol.replace(':', '') ?? '', getPort: () => Number(parsed?.port || -1), getQuery: () => parsed?.search.slice(1) || null, getText: () => '' };
    }
    case 'File': {
      const p = toStr(args[args.length - 1] ?? '');
      run.warnOnce(`new-file:${node.s}`, 'new File(...) runs on the controller, not on the agent, and needs script approval; it was mocked here', node,
        'Use readFile / writeFile / fileExists, which run in the workspace on the agent.');
      return { __special: 'java.io.File', __str: () => p, getName: () => p.split('/').pop(), getPath: () => p, exists: () => true, isDirectory: () => false, getText: () => '', listFiles: () => [], mkdirs: () => true, delete: () => true };
    }
    default: {
      run.noteAutoMock('class', simple, node, { fqcn: cls, ref: true });
      return makeStub(run, `new ${simple}()`, { kind: 'class', root: simple, fqcn: cls });
    }
  }
}
