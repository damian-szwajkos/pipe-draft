# PipeDraft

Dry-run Jenkins pipelines in the browser. Paste a Jenkinsfile and see which stages run, when, and why, for every kind of build: a push to `main`, a pull request, a tag, a nightly cron run, or a run where a command fails. Nothing is executed and nothing leaves the browser. Built alongside [ArchDraft](https://damian-szwajkos.github.io/arch-draft/), CloudDraft and KubeDraft.

**Live:** https://damian-szwajkos.github.io/pipe-draft/ · [Playground](https://damian-szwajkos.github.io/pipe-draft/play.html)

## Run

```bash
python3 serve.py 5188      # or any static server
npm test                   # engine tests (Node 20+)
node tests/smoke.mjs       # print every example × context outcome
```

Then open http://localhost:5188 for the landing page, or http://localhost:5188/play.html for the playground. There is no build step and there are no dependencies.

## What it does

- **Live checks, runs on demand.** Syntax and structure are checked as you type. A run simulates every context at once, and only when you press **Run** (or <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd>). The active context is then played back: stages light up as the simulated clock reaches them, parallel branches run side by side, and the console log streams in. <kbd>Esc</kbd> skips to the result. After an edit, the previous results are marked as stale until you run again. Switch on **Auto-run** to run after every change instead.

- **Syntax and structure checks.** A Groovy-subset parser reports compile errors (unclosed blocks and strings, stray tokens) at the exact position. The declarative checks mirror Jenkins' validator: missing `agent`/`stages`, steps outside `steps { }`, Groovy code that needs `script { }`, unknown `when` conditions, `post` conditions and agent types, duplicate stage names, environment values, cron specs and matrix axes. Lints flag an `input` step that holds an executor, a `when` without `beforeAgent`, a missing global timeout, and secrets interpolated into `sh`.
- **Run contexts.** Each context describes one build: branch, pull request or tag, the build cause, changed files, commit messages, parameters, the previous result, the input decision and mock rules. The multibranch environment is set the way Jenkins sets it, for example `BRANCH_NAME = PR-42` on pull requests and the tag name on tag builds.
- **Parameters.** The `parameters` block (or `properties([parameters([...])])` in a scripted pipeline) is shown as a form above the stages, like Jenkins' *Build with Parameters*. Values apply to the selected context; changing one turns it into a manual build, because Jenkins starts branch, PR and timer builds with the defaults.
- **Builds that start builds.** A `build job:` step runs the build it starts. `build job: "shop-api/prerelease"` is the `prerelease` branch of the same multibranch project, so it runs the same Jenkinsfile with `BRANCH_NAME=prerelease`. Any other name is a separate pipeline job: add its Jenkinsfile with **+ Job** above the editor. Job names resolve like Jenkins does (next to the calling job first, then from the root, `../` and a leading `/` work). The started build gets the passed parameters and an upstream cause (`triggeredBy 'UpstreamCause'` is true). With `wait: true` (the default) its result is the step's result and a failure propagates unless `propagate: false`; `wait: false` queues it and goes on. Parameters the downstream job doesn't declare are flagged (Jenkins drops them), a value a `choice` doesn't allow fails the step, a chain that starts itself is stopped, and a job with no Jenkinsfile here is mocked as before. Started builds are drawn below the one that started them, play back in time with it, and have their own log, details and a row in the condition matrix.
- **Mocks.** Every command succeeds. Shell commands whose output scripts parse return plausible output: git (`rev-parse`, `describe`, `diff --name-only`, `log --pretty`, `rev-list --count`, `merge-base`, `ls-remote`), `curl -w '%{http_code}'` (200), `wc -l`, `date +FORMAT`, `jq .version`, `aws sts get-caller-identity`, `mktemp` and `echo $VAR` (expanded, secrets masked). A mock rule (text or `/regex/`, exit code, stdout, first N calls only) makes `sh`, `junit`, `build`, `httpRequest`, `readFile`, a plugin step or a library call fail or return output; JSON stdout becomes a map or list.
- **Third-party dependencies, mocked on the fly.** What is not in Jenkins core is detected and stood in for, and listed under *Mocked on the fly* in the run, each with a shortcut to a mock rule:
  - **Plugin steps** (190 of them: Artifactory, Nexus, AWS, Azure, Vault, Jira, Slack, SonarQube, Dependency-Check, …) are named with their plugin in the Problems panel. They succeed, run their block, and return a stand-in whose properties and methods keep code going (`report.policyAlerts.size()` is 0). Block steps export their variables (`withVault` secrets, `configFileProvider` file paths).
  - **Credential bindings** from plugins (`aws`, `azureServicePrincipal`, `gitUsernamePassword`, `kubeconfigFile`, `[$class: 'AmazonWebServicesCredentialsBinding', …]`, any binding with `*Variable` arguments) set masked variables, with the plugin's default names where none are given. A missing credential still fails.
  - **Shared libraries:** with `@Library` (or the `library` step), unknown steps are library steps and unknown objects (`utils.notify()`) are library globals; both are mocked, and `library()`/`load` return stand-ins. Without a library they are mocked too, with a warning, since an implicitly loaded library may provide them. A bare unknown name is still a `MissingPropertyException`, as a typo is in Jenkins.
  - **Classes:** `JsonOutput`, `JsonBuilder`, `UUID`, `java.time`, `SimpleDateFormat`, `URLEncoder`, `String.format`, `Integer.parseInt` and similar behave; other classes (`new com.acme.Client()`, `Jenkins.instance`, with a script-approval warning) are stood in for. Plugin globals such as `manager` (Groovy Postbuild) are too.
  - `def x = readJSON file: 'p.json'`, `def vars = checkout scm` and other command calls used as values parse.
- **Engine.** Declarative semantics: the `when` evaluation order (`beforeOptions`/`beforeInput`/`beforeAgent`), "skipped due to earlier failure(s)", `skipStagesAfterUnstable`, parallel branches and `failFast`, matrix cells with excludes, stage `options { retry; timeout }`, `post` condition order and `changed`/`fixed`/`regression`, `catchError`, `warnError`, `unstable`, `input` and `credentials()`. Scripted pipelines run through the same interpreter (`node`, `stage`, `parallel`, if/for/try, methods), and each stage that never ran says why (for example "if (…) was false").
- **Practice scenarios.** `scenarios.html` lists exercises based on real pipeline problems: a PR that deploys to production, releases from tags, leaked secrets, flaky tests, hung builds, a monorepo, slow sequential tests and a downstream hand-off. Each opens in the playground (`play.html?s=<id>`) with a brief, a starter Jenkinsfile and a test: a set of builds (push, PR, tag, failing test, manual run) that are also the run contexts. **Check my setup** simulates every build and runs the scenario's checks (requirements, bonus, anti-patterns) for a score; hints, a reference solution and progress (in this browser) as in KubeDraft.
- **Learning path and Basics guide.** `learn.html` explains Jenkins pipelines in 18 short topics (Jenkinsfiles, multibranch, `when`, credentials, `post`, retry and timeout, parallel stages, downstream jobs ...), each with an example, the parts that matter, common mistakes and links to try it. `path.html` orders the topics and scenarios into six stages, from a first Jenkinsfile to pipelines that start each other, with progress, an "Up next" card and milestones. Concept chips in a scenario brief link to the matching topic, and a passed scenario points to the next step on the path. Same pages as KubeDraft's.
- **Views.** A stage graph, details for each stage (its conditions, the `when` tree evaluated for this context, evaluation order, steps, post), a condition matrix of stages × contexts, a Jenkins-style console log, and line coverage in the editor gutter.

## Layout

| Path | Role |
|---|---|
| `src/engine/lexer.js`, `parser.js` | Groovy-subset tokenizer and parser (GStrings, closures, command expressions, slashy regex) |
| `src/engine/model.js`, `catalog.js` | Declarative model, structure checks, lints, static stage tree for scripted pipelines |
| `src/engine/conditions.js` | `when` conditions: static description and runtime evaluation with explanations |
| `src/engine/interp.js` | Groovy interpreter (collections, closures, exceptions, String/List/Map methods) |
| `src/engine/engine.js` | `analyze()` and `simulate()`: run model, mocked steps, globals (`env`, `params`, `currentBuild`, `docker`) |
| `src/engine/automock.js` | Third-party dependencies mocked on the fly: plugin step and credential-binding catalogs, the stand-in object, classes |
| `src/engine/contexts.js` | Run contexts, the environment and build causes, preset and suggested contexts |
| `src/engine/jobs.js` | Which Jenkinsfile a `build job:` step starts (job name resolution), and the chain of builds a run started |
| `play.html`, `styles.css`, `src/ui/` | Playground: editor, SVG stage graph with playback, app wiring (`?example=<id>` opens an example, `?embed=1` is used by the landing page) |
| `index.html`, `site.css`, `src/site/landing.js` | Landing page (shares its look with KubeDraft) |
| `src/examples.js` | Example Jenkinsfiles with their own contexts |
| `src/practice.js`, `src/scenarios/`, `src/concepts.js` | Practice scenarios: the scenario format, the test runner and the check context, scoring and progress; one file per scenario; the concept glossary |
| `scenarios.html`, `src/site/catalog.js`, `src/ui/practice-ui.js` | Scenario catalog (search, level and industry filters) and practice mode in the playground (Brief and Review tabs, hints, reference) |
| `learn.html`, `path.html`, `src/site/guide-content.js`, `path-content.js`, `path-progress.js`, `learn.js`, `path.js` | Basics guide and learning path: topic content, the path's stages, progress in this browser |

## Limits

- This is a model of Jenkins, not Jenkins. Shared libraries and plugins are not loaded: their steps, globals and classes are mocked on the fly, so what they really return or check is only as good as your mock rules.
- The Groovy subset covers what Jenkinsfiles use day to day. It does not support classes, metaprogramming or `@NonCPS` semantics.
- Durations are estimates. They exist so that `timeout`, `failFast` and the timeline behave plausibly.
