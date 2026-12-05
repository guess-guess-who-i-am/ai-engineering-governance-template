#!/usr/bin/env node
import { createHash } from "node:crypto";
import { chmod, cp, mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from 'node:events';
import { fileURLToPath } from "node:url";
import { managedFiles as researchFiles } from './install-research-services-mac.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const INSTALLER = path.join(SCRIPT_DIR, "install-codex-profile-mac.mjs");
const DEPLOYER = path.join(SCRIPT_DIR, "deploy-codex-profile-mac.sh");
const REPOSITORY_ROOT = path.dirname(SCRIPT_DIR);

function hash(data) { return createHash("sha256").update(data).digest("hex"); }

function run(file, args, { home, input = "", extraEnv = {} } = {}) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd: REPOSITORY_ROOT,
    encoding: "utf8",
    input,
    env: { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: path.join(home, ".codex"), HF_HOME: process.env.HF_HOME || path.join(os.tmpdir(), "codex-profile-hf-cache"), TRANSFORMERS_CACHE: process.env.TRANSFORMERS_CACHE || path.join(os.tmpdir(), "codex-profile-hf-cache"), CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS: process.env.CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS || "2", CODEX_SKILL_REGISTRY_FOREGROUND: "1", ...extraEnv }
  });
  return result;
}

function runShell(file, args, { home, input = "", extraEnv = {} } = {}) {
  return spawnSync("/bin/sh", [file, ...args], {
    cwd: REPOSITORY_ROOT,
    encoding: "utf8",
    input,
    env: { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: path.join(home, ".codex"), HF_HOME: process.env.HF_HOME || path.join(os.tmpdir(), "codex-profile-hf-cache"), TRANSFORMERS_CACHE: process.env.TRANSFORMERS_CACHE || path.join(os.tmpdir(), "codex-profile-hf-cache"), CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS: process.env.CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS || "2", CODEX_SKILL_REGISTRY_FOREGROUND: "1", ...extraEnv }
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function latestBackup(home) {
  const root = path.join(home, ".codex", "backups", "portable-profile");
  const names = await readdir(root);
  names.sort();
  return path.join(root, names.at(-1));
}

async function seedHome(home, marker) {
  await mkdir(path.join(home, ".codex"), { recursive: true });
  await writeFile(path.join(home, ".codex", "AGENTS.md"), `${marker}\n`);
  await writeFile(path.join(home, ".codex", "hooks.json"), `${JSON.stringify({ old: marker })}\n`);
  await writeFile(path.join(home, ".codex", "auth.json"), `${JSON.stringify({ sentinel: marker })}\n`);
  await writeFile(path.join(home, ".codex", "config.toml"), `sentinel = "${marker}"\n`);
  const systemSkill = path.join(home, ".codex", "skills", ".system", "skill-installer");
  await mkdir(systemSkill, { recursive: true });
  await writeFile(path.join(systemSkill, "SKILL.md"), "---\nname: skill-installer\ndescription: Install skills from a curated list or repository path.\n---\nfixture\n");
}

  const root = await mkdtemp(path.join(os.tmpdir(), "codex-profile-mac-test-"));
const skillFixture = path.join(root, "external skills with spaces");
const skillCatalog = path.join(skillFixture, "_catalog_cn.json");
const fixtureSkillDir = path.join(skillFixture, "acme-astro-islands");
await mkdir(fixtureSkillDir, { recursive: true });
await writeFile(path.join(fixtureSkillDir, "SKILL.md"), "---\nname: astro-islands\ndescription: Build Astro islands architecture and hydration patterns.\n---\nfixture\n");
await writeFile(skillCatalog, JSON.stringify({ skills: [
  { name: "astro-islands", dir: "acme-astro-islands", description: "Build Astro islands architecture", problem_cn: "Astro islands", when_cn: "Astro rendering", c1: "islands", c2: "hydration", key: "astro-islands" },
  { name: "missing-skill", dir: "missing-skill", description: "missing", problem_cn: "missing", when_cn: "missing", key: "missing-skill" }
] }));
let researchFixture;
try {
  const home = path.join(root, "home with spaces");
  await seedHome(home, "KEEP_CUSTOM_CONFIGURATION");
  await mkdir(path.join(home, '.codex/skill-registry'), { recursive: true });
  await mkdir(path.join(home, ".codex", "tools", "graph-tool-call-venv", "bin"), { recursive: true });
  await mkdir(path.join(home, ".codex", "skill-registry"), { recursive: true });
  await cp(path.join(REPOSITORY_ROOT, "codex-profile", "mac", "hooks", "graph_skill_index.py"), path.join(home, ".codex", "hooks", "graph_skill_index.py"));
  await writeFile(path.join(home, ".codex", "skill-registry", "external-library-config.json"), JSON.stringify({ root: skillFixture, catalog: skillCatalog, requireComplete: false, chineseEmbedding: 'paraphrase-multilingual-MiniLM-L12-v2' }));
  const graphPython = path.join(home, ".codex", "tools", "graph-tool-call-venv", "bin", "python");
  const graphShim = path.join(root, "graph-tool-call-python-shim");
  await writeFile(graphShim, `#!/usr/bin/env python3
import json, os, pathlib, socket, sys, time
args = sys.argv[1:]
if "-c" in args:
    if "model cache ready:" in args[args.index("-c")+1]:
        print("model cache ready: installation fixture (no real models)")
        raise SystemExit(0)
    os.execv(sys.executable, [sys.executable, *args])
def value(name):
    return args[args.index(name) + 1]
if "build" in args:
    output = pathlib.Path(value("--output"))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("{}\\n", encoding="utf-8")
    print(json.dumps({"schemaVersion":"graph-tool-call-skills/1","graphToolCallVersion":"test-shim","embedding":"sentence-transformers/all-MiniLM-L6-v2","chineseEmbedding":value("--chinese-embedding") if "--chinese-embedding" in args else "","catalogSkillCount":2,"skillCount":1,"externalSkillCount":1,"ownedSkillCount":0,"mcpToolCount":0,"missingSkillCount":1,"invalidSkillCount":0,"graphPath":str(output)}))
elif "serve" in args:
    socket_path = pathlib.Path(value("--socket"))
    socket_path.parent.mkdir(parents=True, exist_ok=True)
    try: socket_path.unlink()
    except FileNotFoundError: pass
    marker = os.environ.get("CODEX_GRAPH_TOOL_WORKER_MARKER")
    if marker: pathlib.Path(marker).open("a", encoding="utf-8").write("serve\\n")
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(str(socket_path)); server.listen(4); server.settimeout(0.2)
    deadline = time.time() + float(os.environ.get("CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS", "10"))
    try:
        while time.time() < deadline:
            try: connection, _ = server.accept()
            except socket.timeout: continue
            deadline = time.time() + float(os.environ.get("CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS", "10"))
            with connection:
                payload = json.loads(connection.recv(65536))
                if marker: pathlib.Path(marker).open("a", encoding="utf-8").write("request\\n")
                results = [{"name":"astro-islands","description":"Build Astro islands architecture and hydration patterns","path":${JSON.stringify(path.join(skillFixture, "acme-astro-islands", "SKILL.md"))},"score":1,"confidence":"worker","keyword_score":1,"graph_score":0,"embedding_score":0,"kind":"skill","mcp_server":""}] if "astro" in payload.get("query", "").lower() else []
                connection.sendall((json.dumps({"ok": True, "results": results}) + "\\n").encode())
    finally:
        server.close()
        try: socket_path.unlink()
        except FileNotFoundError: pass
elif "retrieve" in args:
    marker = os.environ.get("CODEX_GRAPH_TOOL_WORKER_MARKER")
    if marker: pathlib.Path(marker).open("a", encoding="utf-8").write("retrieve\\n")
    print(json.dumps([{"name":"astro-islands","description":"Build Astro islands architecture and hydration patterns","path":"external skills with spaces/acme-astro-islands/SKILL.md","score":1,"confidence":"test","keyword_score":1,"graph_score":0,"embedding_score":0,"kind":"skill","mcp_server":""}]))
`);
  await chmod(graphShim, 0o700);
  const graphToolPython = process.env.CODEX_GRAPH_TOOL_PYTHON || graphShim;
  const authFile = path.join(home, ".codex", "auth.json");
  const configFile = path.join(home, ".codex", "config.toml");
  const authBefore = hash(await readFile(authFile));
  const workerMarker = path.join(root, "graph-worker-marker.txt");

  const install = run(INSTALLER, ["--home", home, "--json"], { home, extraEnv: { CODEX_EXTERNAL_SKILL_ROOT: skillFixture, CODEX_EXTERNAL_SKILL_CATALOG: skillCatalog, CODEX_GRAPH_TOOL_PYTHON: graphToolPython, CODEX_GRAPH_TOOL_WORKER_MARKER: workerMarker } });
  assert(install.status === 0, `clean install failed: ${install.stderr || install.stdout}`);
  assert(JSON.parse(await readFile(path.join(home, ".codex/skill-registry/skills-index.json"), "utf8")).skills.length > 0, "clean install did not publish the registry before activating routing");
  const semanticSource = await readFile(path.join(REPOSITORY_ROOT, "codex-profile/mac/hooks/semantic-relations.json"));
  const installedSemantic = await readFile(path.join(home, ".codex/hooks/semantic-relations.json"));
  assert(installedSemantic.equals(semanticSource), "global install omitted or modified the portable relation registry");
  assert(JSON.parse(installedSemantic).verification.citationAuditComplete === true, "installed relations have not passed citation verification");
  assert((await readFile(path.join(home, ".codex/hooks/routing-context.mjs"))).equals(await readFile(path.join(REPOSITORY_ROOT, "codex-profile/.codex/hooks/routing-context.mjs"))), "global context resolver missing or changed");
  const result = JSON.parse(install.stdout);
  assert(result.status === "installed" && result.changedFiles > 0, "installer did not report a real installation");
  assert((await readFile(path.join(home, ".codex", "skill-registry", "external-library-config.json"), "utf8")).includes(skillFixture), "installer did not configure the external global Skill library");
  const externalSettings = JSON.parse(await readFile(path.join(home, '.codex/skill-registry/external-library-config.json'), 'utf8'));
  assert(externalSettings.requireComplete === false && externalSettings.chineseEmbedding === 'paraphrase-multilingual-MiniLM-L12-v2', 'update erased existing embedding/completeness settings');
  assert(hash(await readFile(authFile)) === authBefore, "installer changed auth.json");
  const config = await readFile(configFile, "utf8");
  assert(config.includes('sentinel = "KEEP_CUSTOM_CONFIGURATION"'), "installer removed unrelated config.toml content");
  assert(config.includes('web_search = "live"'), "installer did not enable live web search");
  assert(config.includes("hooks = true") && config.includes("multi_agent = true"), "installer did not enable Hooks and multi-agent");
  assert(config.includes("enabled = true") && config.includes("max_concurrent_threads_per_session = 20"), "installer did not configure 20 concurrent agents");

  const agents = await readFile(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert(agents.includes("KEEP_CUSTOM_CONFIGURATION"), "existing AGENTS.md content was lost");
  assert((agents.match(/ai-engineering-governance-template:begin/g) || []).length === 1, "managed AGENTS.md block is missing or duplicated");
  const hooks = JSON.parse(await readFile(path.join(home, ".codex", "hooks.json"), "utf8"));
  assert(hooks.hooks.UserPromptSubmit[0].hooks.length === 1 && hooks.hooks.SessionStart[0].hooks.length === 1, "hooks.json does not use one stable dispatcher per event");
  for (const event of ['PreToolUse', 'PostToolUse']) assert(hooks.hooks[event]?.[0]?.hooks[0]?.command.includes('hook-dispatch.mjs'), `${event} in-task routing not installed`);
  assert((await readFile(path.join(home, '.codex/hooks/routing-checkpoint.mjs'))).equals(await readFile(path.join(REPOSITORY_ROOT, 'codex-profile/.codex/hooks/routing-checkpoint.mjs'))), 'in-task routing dependency missing');
  assert(hooks.hooks.UserPromptSubmit[0].hooks[0].timeout === 60, "UserPromptSubmit dispatcher timeout is below the GraphToolCall route budget");
  const hookCommand = hooks.hooks.UserPromptSubmit[0].hooks[0].command;
  assert(hookCommand.includes(process.execPath) && hookCommand.includes("hook-dispatch.mjs"), "hooks.json does not pin the absolute Node executable and dispatcher path");
  const dispatcherSource = await readFile(path.join(home, ".codex", "hooks", "hook-dispatch.mjs"), "utf8");
  assert(dispatcherSource.includes('own("skill-router", 60000)'), "dispatcher UserPromptSubmit handler timeout is below the GraphToolCall route budget");
  const targets = JSON.parse(await readFile(path.join(home, ".codex", "prompt-publisher", "methodology-targets.json"), "utf8"));
  assert(targets.validatorFile.endsWith("validate-methodology-routing.mjs"), "macOS publisher still targets the PowerShell validator");
  assert(targets.refreshRegistryFile.endsWith("refresh-skill-registry.mjs"), "macOS publisher still targets the PowerShell registry refresher");
  assert(targets.routes.filter((route) => route.skillFile).every((route) => route.skillFile === `../../.agents/skills/${route.id}/SKILL.md`), "installed publisher does not target global Skills");
  const expectedSkills = [
    "manage-global-methodology", "method-engineering-execution", "method-evaluation-gates",
    "method-github-delivery", "method-research-evidence", "method-task-tree",
    "build-designed-interface", "clarify-before-build", "establish-test-strategy",
    "evolve-contracts", "fix-regression-with-tdd", "model-project-domain",
    "review-governance-framework", "review-project-diff", "start-new-project",
    "systematic-debugging", "verify-before-completion", "preserve-purpose", "write-pr-description",
    "task-tree-chain-run", "task-tree-core-state", "task-tree-grill", "task-tree-subtree-run",
    "skill-supply-chain-review", "desktop-task-workflow", "parallel-web-research"
  ];
  for (const name of expectedSkills) {
    const skill = await readFile(path.join(home, ".agents", "skills", name, "SKILL.md"), "utf8");
    assert(skill.includes(`name: ${name}`), `global Skill ${name} is missing or has invalid frontmatter`);
  }

  const backup = await latestBackup(home);
  const manifest = JSON.parse(await readFile(path.join(backup, "manifest.json"), "utf8"));
  assert(manifest.files.some((item) => item.destination.endsWith(path.join(".codex", "AGENTS.md")) && item.existed), "backup manifest does not record the previous AGENTS.md");
  assert(manifest.files.some((item) => item.destination.endsWith(path.join(".codex", "hooks.json")) && item.existed), "backup manifest does not record the previous hooks.json");

  const envArgs = { home };
  const refreshInput = `${JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: REPOSITORY_ROOT })}\n`;
  const refresh = run(path.join(home, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { ...envArgs, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
  assert(refresh.status === 0, `Skill registry refresh failed: ${refresh.stderr || refresh.stdout}`);
  const registry = JSON.parse(await readFile(path.join(home, ".codex", "skill-registry", "skills-index.json"), "utf8"));
  assert(registry.schemaVersion === "codex-skill-registry/2", "portable registry does not use the multi-root schema");
  assert(registry.externalSkillCount === 1 && registry.externalMissingSkillCount === 1, `external Skill graph counts are wrong: ${registry.externalSkillCount}/${registry.externalMissingSkillCount}`);
  const externalGraph = path.join(home, ".codex", "skill-registry", "skills.graph.json");
  assert((await stat(externalGraph)).size > 0, "GraphToolCall graph index is empty");
  const graphStat = await stat(externalGraph);
  const refreshAgain = run(path.join(home, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { ...envArgs, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
  assert(refreshAgain.status === 0 && (await stat(externalGraph)).mtimeMs === graphStat.mtimeMs, "unchanged graph inputs caused a rebuild");
  const editedOwnedSkill = path.join(home, ".agents", "skills", "systematic-debugging", "SKILL.md");
  const ownedSkillBefore = await readFile(editedOwnedSkill, "utf8");
  await writeFile(editedOwnedSkill, `${ownedSkillBefore}\nChanged fixture with the same Skill count.\n`);
  const editedRefresh = run(path.join(home, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { ...envArgs, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
  assert(editedRefresh.status === 0 && (await stat(externalGraph)).mtimeMs !== graphStat.mtimeMs, "same-count Skill edit did not invalidate the graph");
  await writeFile(editedOwnedSkill, ownedSkillBefore);
  const mcpFixture = path.join(root, "mcp-refresh-fixture.mjs");
  const mcpVersion = path.join(root, "mcp-refresh-description.txt");
  await writeFile(mcpVersion, "version one");
  await writeFile(mcpFixture, `import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
for await (const line of createInterface({ input: process.stdin })) {
 const request = JSON.parse(line);
 if (!request.id) continue;
 const result = request.method === 'tools/list' ? { tools: [{name:'fixture-tool',description:readFileSync(process.argv[2],'utf8'),inputSchema:{type:'object'}}] } : {protocolVersion:'2025-06-18',capabilities:{}};
 process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:request.id,result})+'\\n');
}
`);
  await writeFile(configFile, `${config}\n[mcp_servers.refresh_fixture]\ncommand = '${process.execPath}'\nargs = ['${mcpFixture}', '${mcpVersion}']\n`);
  const mcpRefresh = () => run(path.join(home, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { ...envArgs, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
  assert(mcpRefresh().status === 0, "MCP discovery fixture failed");
  const refreshManifestPath = path.join(home, ".codex", "skill-registry", "external-skills-manifest.json");
  const beforeMcpEdit = JSON.parse(await readFile(refreshManifestPath, "utf8"));
  await writeFile(mcpVersion, "version two");
  assert(mcpRefresh().status === 0, "MCP edit refresh failed");
  const afterMcpEdit = JSON.parse(await readFile(refreshManifestPath, "utf8"));
  assert(beforeMcpEdit.graphInputsSha256 !== afterMcpEdit.graphInputsSha256, "same-count MCP definition edit did not invalidate graph inputs");
  await writeFile(configFile, config);
  assert(registry.roots.every((root) => root.source !== "project"), "global registry unexpectedly includes project Skill roots");
  assert(!registry.skills.some((skill) => skill.source === "project"), "global registry unexpectedly indexes project Skills");
  assert(!registry.skills.some((skill) => skill.source === "external-library"), "per-Hook registry must not duplicate the external graph catalog");
  assert(registry.skills.filter((skill) => skill.source === "agents").length === expectedSkills.length, `expected ${expectedSkills.length} installed global Skills in the registry`);
  for (const name of expectedSkills) assert(registry.skills.some((skill) => skill.name === name), `registry is missing ${name}`);
  const validator = run(path.join(home, ".codex", "hooks", "validate-methodology-routing.mjs"), [], envArgs);
  const ruleMap = JSON.parse(await readFile(path.join(home, ".codex/prompts/global-methodology-map.json"), "utf8"));
  assert(validator.status === 0 && validator.stdout.includes(`PASS: ${ruleMap.ruleCount} English rules`), `published-rule validation failed: ${validator.stderr || validator.stdout}`);
  const contextInput = `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "hello", cwd: REPOSITORY_ROOT })}\n`;
  const dispatcher = path.join(home, ".codex", "hooks", "hook-dispatch.mjs");
  const context = run(dispatcher, [], { ...envArgs, input: contextInput });
  const contextPayload = JSON.parse(context.stdout);
  const contextText = String(contextPayload.hookSpecificOutput.additionalContext);
  assert(context.status === 0 && contextText.startsWith("[ADAPTIVE_TOOL_SCHEDULING_CONTRACT_V5]") && contextText.includes("normally 5-8 operations") && contextText.includes("halve it after failures"), "adaptive scheduling contract is absent, not first, or weakened");
  assert(!contextText.includes("# Desktop Task Workflow") && !contextText.includes("# Skill Supply-Chain Review"), "fixed Hook must not inject specialized Skill bodies");
  const routeInput = `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "Please push this release to GitHub", cwd: REPOSITORY_ROOT })}\n`;
  const routed = run(dispatcher, [], { ...envArgs, input: routeInput });
  assert(routed.status === 0 && routed.stdout.includes("method-github-delivery"), `GitHub methodology route did not match: ${routed.stderr || routed.stdout}`);
  const unrelated = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "hello", cwd: REPOSITORY_ROOT })}\n` });
  assert(unrelated.status === 0 && unrelated.stdout.trim() === "{}", "unrelated prompt received a methodology recommendation");
  const installSkillInput = `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "请安装 skill", cwd: REPOSITORY_ROOT })}\n`;
  const installSkill = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, input: installSkillInput });
  assert(installSkill.status === 0 && installSkill.stdout.includes("skill-installer"), `system skill-installer route did not match: ${installSkill.stderr || installSkill.stdout}`);
  const taskTreeInput = `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "帮我精简任务树的核心状态", cwd: REPOSITORY_ROOT })}\n`;
  const taskTree = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, input: taskTreeInput });
  assert(taskTree.status === 0 && taskTree.stdout.includes("task-tree-core-state"), `task-tree core-state route did not match: ${taskTree.stderr || taskTree.stdout}`);
  const supplyChain = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "请审查这个第三方 MCP 插件的供应链风险", cwd: REPOSITORY_ROOT })}\n` });
  assert(supplyChain.status === 0 && supplyChain.stdout.includes("skill-supply-chain-review"), `supply-chain review route did not match: ${supplyChain.stderr || supplyChain.stdout}`);
  const simpleFileQuestion = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "这个文件有几行", cwd: REPOSITORY_ROOT })}\n` });
  assert(simpleFileQuestion.status === 0 && !simpleFileQuestion.stdout.includes("desktop-task-workflow"), "simple factual file question received desktop workflow Skill");
  const workerEnv = { CODEX_GRAPH_TOOL_PYTHON: graphToolPython, CODEX_GRAPH_TOOL_WORKER_MARKER: workerMarker, CODEX_GRAPH_TOOL_WORKER_IDLE_SECONDS: "2" };
  const externalRoute = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, extraEnv: workerEnv, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "Help implement Astro islands hydration patterns", cwd: REPOSITORY_ROOT })}\n` });
  assert(externalRoute.status === 0 && externalRoute.stdout.includes("astro-islands") && externalRoute.stdout.includes("external skills with spaces/acme-astro-islands/SKILL.md"), `GraphToolCall Skill route failed: ${externalRoute.stderr || externalRoute.stdout}`);
  const workerMarkerAfterFirst = await readFile(workerMarker, "utf8");
  const externalRouteAgain = run(path.join(home, ".codex", "hooks", "skill-router.mjs"), [], { ...envArgs, extraEnv: workerEnv, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "Help implement Astro islands hydration patterns", cwd: REPOSITORY_ROOT })}\n` });
  assert(externalRouteAgain.status === 0 && externalRouteAgain.stdout.includes("astro-islands"), `Persistent GraphToolCall worker did not answer a second route: ${externalRouteAgain.stderr || externalRouteAgain.stdout}`);
  const workerMarkerContents = await readFile(workerMarker, "utf8").catch(() => "missing");
  assert(workerMarkerContents === workerMarkerAfterFirst + "request\n", `GraphToolCall route did not reuse the persistent worker protocol: ${workerMarkerContents}`);

  const fixtureDirectory = path.join(root, "dispatcher-fixtures");
  await mkdir(fixtureDirectory, { recursive: true });
  const fixtureFiles = [];
  const fixtureNames = Array.from({ length: 20 }, (_, index) => `handler-${String(index + 1).padStart(2, "0")}`);
  for (const name of fixtureNames) {
    const file = path.join(fixtureDirectory, `${name}.mjs`);
    await writeFile(file, `const started=Date.now(); await new Promise((resolve) => setTimeout(resolve, 600)); const ended=Date.now(); process.stdout.write(JSON.stringify({hookSpecificOutput:{hookEventName:"UserPromptSubmit",additionalContext:"${name}:"+started+":"+ended}}));\n`);
    fixtureFiles.push(file);
  }
  const parallel = run(dispatcher, [], {
    ...envArgs,
    input: contextInput,
    extraEnv: {
      CODEX_HOOK_DISPATCH_TEST_MODE: "1",
      CODEX_HOOK_DISPATCH_HANDLERS_JSON: JSON.stringify(fixtureFiles)
    }
  });
  assert(parallel.status === 0 && fixtureNames.every((name) => parallel.stdout.includes(name)), "dispatcher did not merge all 20 fixture Hooks");
  const intervals = [...parallel.stdout.matchAll(/handler-\d{2}:(\d+):(\d+)/g)].map((match) => ({ start: Number(match[1]), end: Number(match[2]) }));
  assert(intervals.length === 20, `dispatcher did not expose 20 timing intervals: ${parallel.stdout}`);
  assert(Math.max(...intervals.map((item) => item.start)) < Math.min(...intervals.map((item) => item.end)), `dispatcher child intervals did not overlap: ${JSON.stringify(intervals)}`);
  const failedHandler = run(dispatcher, [], {
    ...envArgs,
    input: contextInput,
    extraEnv: {
      CODEX_HOOK_DISPATCH_TEST_MODE: "1",
      CODEX_HOOK_DISPATCH_HANDLERS_JSON: JSON.stringify([path.join(fixtureDirectory, "missing.mjs")])
    }
  });
  assert(failedHandler.status !== 0 && failedHandler.stderr.includes("exited with code"), "dispatcher test mode hid a child failure");
  assert(failedHandler.stderr.includes("Cannot find module"), "dispatcher discarded the failing child's stderr");

  const deployHome = path.join(root, "one-click-home");
  await seedHome(deployHome, "ONE_CLICK_SENTINEL");
  const taskTreeRuntime = path.join(root, "task-tree-runtime");
  await mkdir(path.join(taskTreeRuntime, "node_modules/@modelcontextprotocol"), { recursive: true });
  await symlink(path.join(REPOSITORY_ROOT, "node_modules/@modelcontextprotocol/sdk"), path.join(taskTreeRuntime, "node_modules/@modelcontextprotocol/sdk"), 'dir');
  researchFixture = spawn(process.execPath, ['--input-type=module', '-e', `
    import http from 'node:http';
    const server=http.createServer((req,res)=>{req.resume();res.setHeader('content-type','application/json');res.end(JSON.stringify({tools:[{name:'technical_research_batch',inputSchema:{type:'object'}},{name:'complementary_search_batch',inputSchema:{type:'object'}}]}));});
    server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
  `], {stdio:['ignore','pipe','inherit']});
  const [fixturePort] = await once(researchFixture.stdout, 'data');
  process.env.CODEX_RESEARCH_BASE_URL = 'http://127.0.0.1:' + String(fixturePort).trim();
  await mkdir(path.join(taskTreeRuntime, "scripts"), { recursive: true });
  await writeFile(path.join(taskTreeRuntime, "scripts", "mcp-server.mjs"), `#!/usr/bin/env node
import { createInterface } from 'node:readline';
for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line);
  if (!request.id) continue;
  const result = request.method === "tools/list"
    ? { tools: [{ name: "task_tree_focus" }, { name: "task_tree_write" }] }
    : { protocolVersion: "2025-06-18", capabilities: {} };
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }) + "\\n");
}
`);
  await writeFile(path.join(taskTreeRuntime, "scripts", "install-codex-mcp.mjs"), `#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
const args = process.argv.slice(2); const at = (name) => args[args.indexOf(name) + 1];
const home = at("--codex-home"); const entry = at("--entry");
await mkdir(home, { recursive: true });
const configPath = home + "/config.toml";
let config = "";
try { config = await (await import("node:fs/promises")).readFile(configPath, "utf8"); } catch {}
if (!config.includes("[mcp_servers.task_tree]")) {
  config += "\\n[mcp_servers.task_tree]\\ncommand = '" + process.execPath + "'\\nargs = ['" + entry + "']\\nstartup_timeout_sec = 30\\n";
}
if (!/^enable_mcp_apps\\s*=\\s*true$/m.test(config)) {
  const featureHeader = config.indexOf("[features]");
  if (featureHeader < 0) config += "\\n[features]\\nenable_mcp_apps = true\\n";
  else {
    const nextHeader = config.slice(featureHeader + 10).search(/\\n\\s*\\[/);
    const insertAt = nextHeader < 0 ? config.length : featureHeader + 10 + nextHeader;
    config = config.slice(0, insertAt).replace(/\\s*$/, "\\n") + "enable_mcp_apps = true\\n" + config.slice(insertAt);
  }
}
await writeFile(configPath, config);
`);
  await chmod(path.join(taskTreeRuntime, "scripts", "mcp-server.mjs"), 0o700);
  await chmod(path.join(taskTreeRuntime, "scripts", "install-codex-mcp.mjs"), 0o700);
  const deploySource = path.join(root, "deployment-source");
  await mkdir(path.join(deploySource, "scripts"), { recursive: true });
  await mkdir(path.join(deploySource, "codex-profile"), { recursive: true });
  await writeFile(path.join(deploySource, "scripts", "deploy-codex-profile-mac.sh"), "#!/bin/sh\nexit 0\n");
  const deploy = runShell(DEPLOYER, ["--home", deployHome], { home: deployHome, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython, CODEX_PROFILE_SKILL_SOURCE: skillFixture, CODEX_PROFILE_SKILL_CATALOG: skillCatalog, TASK_TREE_RUNTIME_ROOT: taskTreeRuntime } });
  assert(deploy.status === 0, `one-click deployment failed: ${deploy.stderr || deploy.stdout}`);
  assert(deploy.stdout.includes("available to every Codex workspace"), "one-click deployment did not report its global workspace scope");
  const initialCatalog = JSON.parse(await readFile(path.join(deployHome, ".codex/skill-registry/mcp-tools.json"), "utf8"));
  assert(JSON.stringify(initialCatalog).includes('complementary_search_batch'), "one-click deployment activated routing before indexing the search MCP");
  const deployedRefresh = run(path.join(deployHome, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { home: deployHome, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
  assert(deployedRefresh.status === 0, `one-click SessionStart refresh failed: ${deployedRefresh.stderr || deployedRefresh.stdout}`);
  const deployedRegistry = JSON.parse(await readFile(path.join(deployHome, ".codex", "skill-registry", "skills-index.json"), "utf8"));
  assert(deployedRegistry.skills.filter((skill) => skill.source === "agents").length === expectedSkills.length, "one-click deployment did not register all global Skills");
  const deployedConfig = await readFile(path.join(deployHome, ".codex", "config.toml"), "utf8");
  assert(deployedConfig.includes("[mcp_servers.task_tree]") && deployedConfig.includes("enable_mcp_apps = true"), "one-click deployment did not register the global task_tree MCP app");
  const stagedSource = path.join(deployHome, ".codex", "tools", "ai-engineering-governance-template");
  const serviceRunner = path.join(stagedSource, "scripts", "run-codex-profile-service-mac.sh");
  assert(await readFile(serviceRunner, "utf8").then((text) => text.includes("deploy-codex-profile-mac.sh") && text.includes("CODEX_PROFILE_SOURCE") && text.includes("CODEX_PROFILE_SKILL_SOURCE") && text.includes("CODEX_PROFILE_SKILL_CATALOG")), "one-click deployment did not stage a stable global service runner");
  const serviceWorkflow = path.join(deployHome, "Library", "Services", "部署 Codex 全局配置.workflow");
  const workflow = await readFile(path.join(serviceWorkflow, "Contents", "document.wflow"), "utf8");
  assert(workflow.includes("workflowTypeIdentifier") && workflow.includes("com.apple.Automator.servicesMenu") && workflow.includes("serviceInputTypeIdentifier") && workflow.includes("run-codex-profile-service-mac.sh"), "one-click deployment did not install the Finder Quick Action");
  assert(!workflow.includes("Please select one governance repository folder") && !workflow.includes("$repo/scripts/deploy-codex-profile-mac.sh"), "Finder Quick Action still depends on the selected folder being the governance repository");
  const arbitraryWorkspace = path.join(root, "arbitrary-workspace");
  await mkdir(arbitraryWorkspace, { recursive: true });
  const arbitraryDeploy = runShell(serviceRunner, [arbitraryWorkspace], { home: deployHome, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython, CODEX_PROFILE_SOURCE: stagedSource, CODEX_PROFILE_SKILL_SOURCE: skillFixture, CODEX_PROFILE_SKILL_CATALOG: skillCatalog, TASK_TREE_RUNTIME_ROOT: taskTreeRuntime, CODEX_PROFILE_DEBUG: "1" } });
  assert(arbitraryDeploy.status === 0, `Finder Quick Action runner failed for an arbitrary workspace: ${arbitraryDeploy.stderr || arbitraryDeploy.stdout || `exit ${arbitraryDeploy.status}`}`);
  const serviceCheck = runShell(path.join(stagedSource, "scripts", "install-codex-profile-service-mac.sh"), ["--home", deployHome, "--check"], { home: deployHome, extraEnv: { CODEX_PROFILE_SKILL_SOURCE: skillFixture, CODEX_PROFILE_SKILL_CATALOG: skillCatalog } });
  assert(serviceCheck.status === 0, `staged Finder Quick Action check failed: ${serviceCheck.stderr || serviceCheck.stdout}`);

  const syncHome = path.join(root, "quick-action-sync-home");
  await seedHome(syncHome, "QUICK_ACTION_SYNC_SENTINEL");
  const syncLibrarySource = path.join(root, "quick-action-skill-library");
  await mkdir(path.join(syncLibrarySource, "acme-astro-islands"), { recursive: true });
  await writeFile(path.join(syncLibrarySource, "acme-astro-islands", "SKILL.md"), "---\nname: astro-islands\ndescription: Build Astro islands.\n---\nfixture\n");
  await writeFile(path.join(syncLibrarySource, "_catalog_cn.json"), "{\"skills\":[]}");
  const syncSource = path.join(root, "quick-action-source");
  await mkdir(path.join(syncSource, "scripts"), { recursive: true });
  await mkdir(path.join(syncSource, "codex-profile"), { recursive: true });
  await mkdir(path.join(syncSource, "codex-profile", "mac", "quick-actions", "部署 Codex 全局配置.workflow", "Contents"), { recursive: true });
  await writeFile(path.join(syncSource, "codex-profile", "mac", "quick-actions", "部署 Codex 全局配置.workflow", "Contents", "document.wflow"), "fixture workflow\n");
  await writeFile(path.join(syncSource, "scripts", "deploy-codex-profile-mac.sh"), "#!/bin/sh\nexit 0\n");
  const syncRunner = path.join(syncSource, "scripts", "run-codex-profile-service-mac.sh");
  await writeFile(syncRunner, await readFile(path.join(SCRIPT_DIR, "run-codex-profile-service-mac.sh"), "utf8"));
  await writeFile(path.join(syncSource, "scripts", "install-codex-profile-mac.sh"), "#!/bin/sh\nexit 0\n");
  await writeFile(path.join(syncSource, "scripts", "install-codex-profile-mac.mjs"), "process.exit(0);\n");
  await writeFile(path.join(syncSource, "scripts", "test-codex-profile-mac.mjs"), "process.exit(0);\n");
  await writeFile(path.join(syncSource, "scripts", "run-codex-profile-service-mac.sh"), await readFile(syncRunner));
  await writeFile(path.join(syncSource, "scripts", "install-codex-profile-service-mac.sh"), await readFile(path.join(SCRIPT_DIR, "install-codex-profile-service-mac.sh")));
  await writeFile(path.join(syncSource, "scripts", "install-task-tree-mcp-mac.mjs"), "process.exit(0);\n");
  for (const name of ["install-research-services-mac.mjs", ...researchFiles]) await cp(path.join(SCRIPT_DIR, name), path.join(syncSource, "scripts", name));
  await cp(path.join(REPOSITORY_ROOT, "package.json"), path.join(syncSource, "package.json"));
  await cp(path.join(SCRIPT_DIR, "ensure-global-skill-library.mjs"), path.join(syncSource, "scripts", "ensure-global-skill-library.mjs"));
  await writeFile(path.join(syncSource, "scripts", "parallel-run.mjs"), await readFile(path.join(SCRIPT_DIR, "parallel-run.mjs"), "utf8"));
  for (const name of ["install-global-graph-service-mac.mjs", "warm-global-graph.py"]) await cp(path.join(SCRIPT_DIR, name), path.join(syncSource, "scripts", name));
  const syncTools = path.join(syncHome, ".codex", "tools");
  const stagedProfile = path.join(syncTools, "ai-engineering-governance-template");
  await mkdir(path.join(stagedProfile, "scripts"), { recursive: true });
  await mkdir(path.join(stagedProfile, "codex-profile"), { recursive: true });
  await mkdir(path.join(stagedProfile, "codex-profile", "mac", "quick-actions", "部署 Codex 全局配置.workflow", "Contents"), { recursive: true });
  await writeFile(path.join(stagedProfile, "codex-profile", "mac", "quick-actions", "部署 Codex 全局配置.workflow", "Contents", "document.wflow"), "fixture workflow\n");
  await writeFile(path.join(stagedProfile, "scripts", "run-codex-profile-service-mac.sh"), await readFile(syncRunner));
  await writeFile(path.join(stagedProfile, "scripts", "deploy-codex-profile-mac.sh"), "#!/bin/sh\nexit 0\n");
  await writeFile(path.join(stagedProfile, "scripts", "install-codex-profile-mac.sh"), "#!/bin/sh\nexit 0\n");
  await writeFile(path.join(stagedProfile, "scripts", "install-codex-profile-mac.mjs"), "process.exit(0);\n");
  await writeFile(path.join(stagedProfile, "scripts", "test-codex-profile-mac.mjs"), "process.exit(0);\n");
  await writeFile(path.join(stagedProfile, "scripts", "install-task-tree-mcp-mac.mjs"), "process.exit(0);\n");
  await cp(path.join(SCRIPT_DIR, "ensure-global-skill-library.mjs"), path.join(stagedProfile, "scripts", "ensure-global-skill-library.mjs"));
  await writeFile(path.join(stagedProfile, "scripts", "install-codex-profile-service-mac.sh"), await readFile(path.join(SCRIPT_DIR, "install-codex-profile-service-mac.sh")));
  await writeFile(path.join(stagedProfile, "scripts", "parallel-run.mjs"), "stale runner\n");
  const liveLibrary = path.join(syncTools, "skills");
  await mkdir(path.join(liveLibrary, "obsolete-managed-skill"), { recursive: true });
  await mkdir(path.join(liveLibrary, "astro-islands"), { recursive: true });
  await writeFile(path.join(liveLibrary, "keep-user-note.txt"), "user-owned\n");
  await writeFile(path.join(liveLibrary, "obsolete-managed-skill", "SKILL.md"), "obsolete\n");
  await writeFile(path.join(liveLibrary, "astro-islands", "SKILL.md"), "old managed version\n");
  const syncManifestPath = path.join(syncHome, ".codex", "skill-registry", "external-library-manifest.json");
  await mkdir(path.dirname(syncManifestPath), { recursive: true });
  await writeFile(syncManifestPath, JSON.stringify({ destination: liveLibrary, files: [
    { relativePath: "obsolete-managed-skill/SKILL.md", sha256: hash("obsolete\n") },
    { relativePath: "astro-islands/SKILL.md", sha256: hash("old managed version\n") }
  ] }));
  const staleCatalog = path.join(root, "stale-catalog.json");
  await writeFile(staleCatalog, "{\"skills\":[]}");
  const syncInstall = runShell(path.join(syncSource, "scripts", "install-codex-profile-service-mac.sh"), ["--home", syncHome], { home: syncHome, extraEnv: { CODEX_PROFILE_SKILL_SOURCE: syncLibrarySource, CODEX_PROFILE_SKILL_CATALOG: skillCatalog } });
  assert(syncInstall.status === 0, `safe Finder Skill sync failed: ${syncInstall.stderr || syncInstall.stdout}`);
  assert(await readFile(path.join(liveLibrary, "keep-user-note.txt"), "utf8").then((value) => value.includes("user-owned")), "Finder Skill sync deleted user-owned files");
  assert(await readFile(path.join(liveLibrary, "acme-astro-islands", "SKILL.md"), "utf8").then((value) => value.includes("Build Astro islands.")), "Finder Skill sync failed to update managed files");
  assert(await readFile(path.join(liveLibrary, "obsolete-managed-skill", "SKILL.md"), "utf8").then((value) => value.includes("obsolete")), "Finder Skill sync removed a stale unmanaged file");
  assert(await readFile(path.join(liveLibrary, "_catalog_cn.json"), "utf8").then((value) => value.includes("skills")), "Finder Skill sync did not preserve the catalog");
  assert(await readFile(path.join(stagedProfile, "scripts", "parallel-run.mjs"), "utf8").then((value) => value.includes("Execute a dependency DAG in adaptive waves")), "Finder source sync did not update the adaptive scheduler");

  const reinstall = run(INSTALLER, ["--home", home, "--json"], { home, extraEnv: { CODEX_EXTERNAL_SKILL_ROOT: skillFixture, CODEX_EXTERNAL_SKILL_CATALOG: skillCatalog, CODEX_GRAPH_TOOL_PYTHON: graphToolPython } });
  assert(reinstall.status === 0, `repeat install failed: ${reinstall.stderr || reinstall.stdout}`);
  const agentsAfter = await readFile(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert((agentsAfter.match(/ai-engineering-governance-template:begin/g) || []).length === 1, "repeat install duplicated the managed AGENTS.md block");
  const check = run(INSTALLER, ["--home", home, "--check", "--json"], { home, extraEnv: { CODEX_EXTERNAL_SKILL_ROOT: skillFixture, CODEX_EXTERNAL_SKILL_CATALOG: skillCatalog, CODEX_GRAPH_TOOL_PYTHON: graphToolPython } });
  assert(check.status === 0 && JSON.parse(check.stdout).status === "current", `--check failed: ${check.stderr || check.stdout}`);

  const failureHome = path.join(root, "rollback-home");
  await seedHome(failureHome, "ROLLBACK_SENTINEL");
  const oldAgents = await readFile(path.join(failureHome, ".codex", "AGENTS.md"));
  const oldHooks = await readFile(path.join(failureHome, ".codex", "hooks.json"));
  const oldConfig = await readFile(path.join(failureHome, ".codex", "config.toml"));
  const failed = run(INSTALLER, ["--home", failureHome], { home: failureHome, extraEnv: { CODEX_PROFILE_TEST_FAIL_STAGE: "post-write", CODEX_GRAPH_TOOL_PYTHON: graphToolPython } });
  assert(failed.status !== 0, "injected installation failure unexpectedly succeeded");
  assert((await readFile(path.join(failureHome, ".codex", "AGENTS.md"))).equals(oldAgents), "rollback did not restore AGENTS.md");
  assert((await readFile(path.join(failureHome, ".codex", "hooks.json"))).equals(oldHooks), "rollback did not restore hooks.json");
  assert((await readFile(path.join(failureHome, ".codex", "config.toml"))).equals(oldConfig), "rollback did not restore config.toml");
  assert(!await readFile(path.join(failureHome, ".codex", "prompts", "global-every-turn.en.md")).then(() => true, () => false), "rollback left a newly installed prompt behind");

  const fullFixture = process.env.CODEX_PROFILE_FULL_SKILL_FIXTURE;
  if (fullFixture) {
    const fullHome = path.join(root, "full-library-home");
    await seedHome(fullHome, "FULL_LIBRARY_SENTINEL");
  const fullInstall = run(INSTALLER, ["--home", fullHome, "--json"], { home: fullHome, extraEnv: { CODEX_EXTERNAL_SKILL_ROOT: fullFixture, CODEX_EXTERNAL_SKILL_CATALOG: path.join(fullFixture, "_catalog_cn.json"), CODEX_GRAPH_TOOL_PYTHON: graphToolPython } });
    assert(fullInstall.status === 0, `full catalog profile setup failed: ${fullInstall.stderr || fullInstall.stdout}`);
  const fullRefresh = run(path.join(fullHome, ".codex", "hooks", "refresh-skill-registry.mjs"), [], { home: fullHome, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: refreshInput });
    assert(fullRefresh.status === 0, `full catalog indexing failed: ${fullRefresh.stderr || fullRefresh.stdout}`);
    const fullManifest = JSON.parse(await readFile(path.join(fullHome, ".codex", "skill-registry", "external-skills-manifest.json"), "utf8"));
    const fullIndex = await readFile(path.join(fullHome, ".codex", "skill-registry", "skills.graph.json"));
    assert(fullManifest.catalogSkillCount === 15472 && fullManifest.skillCount > 15000, `full catalog was not indexed in its entirety: ${fullManifest.catalogSkillCount}/${fullManifest.skillCount}`);
  const semanticRoute = run(path.join(fullHome, ".codex", "hooks", "skill-router.mjs"), [], { home: fullHome, extraEnv: { CODEX_GRAPH_TOOL_PYTHON: graphToolPython }, input: `${JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "I need to resolve a git merge conflict safely", cwd: REPOSITORY_ROOT })}\n` });
    assert(semanticRoute.status === 0 && semanticRoute.stdout.includes("resolving-merge-conflicts"), `real external Skill was not routed: ${semanticRoute.stderr || semanticRoute.stdout}`);
    console.log(`PASS: full catalog fixture indexed ${fullManifest.skillCount}/${fullManifest.catalogSkillCount} Skills; total index bytes=${Buffer.byteLength(fullIndex)}; example route=resolving-merge-conflicts`);
  }

  console.log("PASS: macOS one-click deployment, profile install, GraphToolCall Skill graph index and routing, global task_tree MCP, 26 owned Skills, global-only registry, system/task-tree/supply-chain routing, merge, manifest backup, credential isolation, published-rule validation, adaptive scheduling contract, dispatcher overlap, failure visibility, idempotent update, check mode, and rollback.");
} finally {
  if(researchFixture)researchFixture.kill();
  await rm(root, { recursive: true, force: true });
}
