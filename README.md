# AI Engineering Governance Template

一个面向 Codex 和其他 Agent Skills 兼容工具的工程治理起点，将常驻规则、领域语义、设计上下文、按需 Skills、确定性门禁和可执行 Flow 分层组织。

最后更新：2026-12-05

GitHub、Stack Overflow 与论文搜索现由用户级常驻服务共享，仅调用官方 API，复用 GitHub 登录，支持跨工作区限流、相同请求合并和崩溃恢复；已有右键部署入口包含官方 API 服务。安装、真实检索和稳定性证据见 [搜索说明](docs/SEARCH_REPAIR_20261111.zh.md)。升级前已运行的旧版 MCP 需重新连接一次；新适配器可继续使用重启后的常驻服务。

全局检索服务现在用一个 Python 进程共享完整图和双语模型，默认两个计算线程，支持100请求接入。实测物理内存足迹由两份合计3.63GB降至约1.88～2.15GB；百路长请求仍有排队，不能保证所有负载下低延迟。根因、结果一致性、全局部署和验证边界见 [共享内存修复](docs/GRAPH_SHARED_MEMORY_20261117.zh.md)，此前架构见 [资源审查](docs/GRAPH_RESOURCE_AUDIT_20261115.zh.md)。

构建依赖指纹、持久化编码批次缓存及图展开/短语计算复用已接入路由分支；同图百路中英文对照的P95与CPU开销均下降，完整结果一致。冷/热构建、并发量实验、部署和未解决边界见[索引与并发加速](docs/GRAPH_INDEX_REUSE_20261205.zh.md)。

修改现有内容时，按需加载 `preserve-purpose`：先核实原目的和实际消费者，明确应保留与应改变的行为，再同时验证原有关键场景和新要求；接口变更、回归修复按对应专项流程补充。验证记录见 [本次证据](docs/evidence/purpose-preservation-20261205.json)。

## 已包含

- `AGENTS.md`：任务路由、权威顺序和验证预算。
- `CONTEXT.md`：稳定术语、关系与歧义裁决。
- `DESIGN.md`：工程工具默认视觉系统。
- `codex-profile/global-skills/`：26 个全局 Skill 的非自动发现版本源；安装后仅由用户级目录加载。
- `scripts/`：治理、Skills、敏感文件和整体检查。
- `scripts/parallel-run.mjs`：依赖感知的自适应命令调度器，默认4路、失败回压、危险任务串行，20仅为硬上限。
- `.kest/flow/`：Markdown-native Flow 示例。
- `requirements/user-stories/`：带稳定验收条件 ID 和证据映射的用户故事。
- `quality/gates.json`：所有测试类别的显式启用、规划或不适用决策。
- `TESTING.md`：功能、契约、E2E、可访问性、性能、安全、供应链和发布证据体系。
- `UPSTREAMS.md`：第三方研究仓库与更新机制。
- `.github/`：CI、Issue 和 PR 模板。
- `codex-profile/`：仅面向 macOS 的全局 Codex Hook、中文方法论源、英文生成物、推荐器和发布器；安装器还合并实时搜索、Hooks、多 Agent 和最多20并发 Agent 的安全上限，并从唯一 Skill 版本源安装全部26个全局 Skills；不含任何登录态或密钥。
- `qualitative/`：带正反样例校准的 LLM 定性门禁。
- `quality/findings.json`：P0–P3 问题、稳定 fingerprint、责任人和生命周期契约。
- `design/catalog.json`：74 条固定 commit、许可证和来源路径的设计参考。
- `site/`：公开文档站，带静态预算、真实浏览器、键盘和 axe 证据。
- `VERSION` / `CHANGELOG.md`：语义化版本与 GitHub Release 边界。

## 快速开始

```powershell
./scripts/update-upstreams.ps1
./scripts/check.ps1
./scripts/invoke-quality-gates.ps1 -Profile release
./scripts/search-design-references.ps1 -Query voice
```

创建一个独立的新项目时，可让 Codex 使用 `$start-new-project` 逐项填写 brief；也可直接运行交互式向导：

```powershell
./scripts/new-project.ps1
```

向导默认把项目建立在本模板的同级目录，先运行治理检查并初始化 Git；只有明确确认后才创建私有 GitHub 仓库。

## 跨电脑复用 Codex 全局配置

当前完整工程保存在公开仓库 `guess-guess-who-i-am/ai-engineering-governance-template`，默认分支是 `main`。`codex-profile/` 是本机 macOS 全局 Codex 配置的可迁移版本；安装后 Skill 只从用户级目录加载，不从项目目录加载。

### 仓库中具体保存了什么

- 全局 `AGENTS.md`：只放进入项目时需要读取一次的跨项目规则和渐进加载原则。
- 中文唯一编辑源：`codex-profile/.codex/prompts/global-methodology-source.zh.md`，保留用户中文原文，是以后增删改方法论的唯一人工入口。
- 英文运行文件：常驻提醒、完整方法论档案、方法论路由和映射文件；由中文源逐行翻译生成，不用润色摘要代替原文。
- 三轮 Hook：固定英文提醒和方法论路由每三轮注入一次，Skill 检索仍按当前任务执行；会话启动、恢复、清理和压缩时也会恢复这些内容。
- 稳定 Hook dispatcher：`UserPromptSubmit` 和 `SessionStart` 各只注册一个入口，内部并发执行常驻提醒、Skill 推荐、可选 capability 推荐和索引刷新。以后增加内部路由不会移动 Hook 索引并使已有信任记录错位。
- 短追问路由：结合当前会话的用户任务、修正和必要的助手方案检索；IDE在Hook前传递有界历史。28例诊断集命中由0/28恢复至完整任务的23/28，详见[机制、部署与实测边界](docs/CONVERSATIONAL_ROUTING.zh.md)。
- 全局调用路由：所有自有/第三方 Skill 和已注册 MCP 的 `tools/list` 工具都先进入本机 GraphToolCall 关系图；每次提示先检索图，再读取命中的 `SKILL.md` 或调用对应 MCP server，不允许绕过索引直接发现外部 Skill/MCP。索引扫描用户级 Codex、`~/.agents/skills`、插件和配置中的 MCP，不扫描项目目录。
- 全局图由 15,472 个第三方 Skill、26 个仓库自有治理 Skill 和已发现的 MCP 工具共同构成；Skill 全部安装到用户级全局目录，所有工作区共享同一套能力，不把 Skill 绑定到某个项目目录。
- 全局图还从明确的输入输出声明建立有出处的产物交接关系，推荐时提示可能的上下游 Skill；当前9条边在6例定向实验中把后续发现覆盖从2/6补至6/6，主推荐命中未变。关系含义、重建方法与验证边界见[实测说明](docs/ARTIFACT_RELATIONS_20261105.zh.md)。
- 方法论发布器：保存中文源后自动翻译、备份、生成中英文文件、更新 Skills 和索引；失败时回滚。
- 26个自有全局 Skills：6个方法 Skill、16个治理 Skill 和4个任务树 Skill；安装器将它们统一写入 `~/.agents/skills`。另将仓库旁私有镜像中的约15,472条第三方 Skill 目录部署到 `~/.codex/tools/skills` 并建立机器本地路由索引，不把第三方镜像打包进公开模板仓库。仓库版本源位于不会被 Codex 自动发现的 `codex-profile/global-skills`，因此项目目录不会产生同名 Skill。
- 63条已归类方法论：常驻21条、研究9条、工程12条、评价10条、GitHub交付1条、任务树10条；机械校验保证零重复、零遗漏。
- 迁移工具：37个受管配置文件，以及安装、同步和安装测试脚本。`codex-profile/README.zh.md` 提供独立说明。

### 不会上传什么

仓库不会保存 API Key、token、cookie、`.env`、`auth.json`、GitHub 登录态、Codex 登录态、日志或机器本地备份。无论仓库公开还是私有，这些凭据都必须留在各自电脑的安全存储中。

远程 LLM 配置允许模型名留空，由远程网关选择模型；需要时只在目标电脑或 GitHub repository secrets 中设置 `LLM_BASE_URL` 和 `LLM_API_KEY`，不要写入仓库文件。

### 在 macOS 安装

完整macOS配置、全局路由与部署说明保留在 `codex/high-concurrency-global-routing` 分支，按用户要求不合并到 `main`。下载后双击仓库根目录 **安装全局配置.command**，安装成功后即可使用持久的Finder右键部署入口；不用手输脚本。缺少15k+Skill库时会自动从独立私有仓库拉取固定版本，需先在新电脑授权GitHub读取该库。图索引会按目标机实际路径重建，常驻worker与候选池随后由Hook启动。完整迁移范围与凭据边界见 `codex-profile/README.zh.md`。

先安装 Git、GitHub CLI、Codex，并确保 Codex 自带 Node.js 可用，然后运行：

```bash
gh auth login
gh repo clone guess-guess-who-i-am/ai-engineering-governance-template -- --branch codex/high-concurrency-global-routing
cd ai-engineering-governance-template
./scripts/deploy-codex-profile-mac.sh
```

不需要打开终端时，在 Finder 中右键任意工作区文件夹，在“快速操作”子菜单中直接选择“部署 Codex 全局配置”；服务调用用户级稳定部署源并发送 macOS 通知，不要求被选中的工作区包含本仓库脚本。服务安装在当前用户的 `~/Library/Services`，重启后仍可用；部署一次后，该用户的所有 Codex 工作区都会使用同一份全局配置。

这一条命令会安装并立即执行漂移检查。配置写入用户级目录，因此同一用户的所有现有和未来 Codex 工作区都会自动使用，不需要在每个项目重复部署。

安装器会：

1. 把目标电脑上即将覆盖的文件备份到 `~/.codex/backups/portable-profile/<时间戳>/`。
2. 安装全局 `AGENTS.md`、非敏感 `config.toml` 默认项、Hook、中文源、英文生成物、发布器、路由配置和25个全局 Skills。
3. 根据目标电脑的用户目录生成 `hooks.json`，不会沿用原电脑的绝对路径。
4. 校验63条方法论的中英文对应关系并刷新 Skill 索引。

安装完成后，在该电脑单独完成 Codex 登录并重新启动 Codex，使全局 `AGENTS.md` 和 Hook 重新加载。完整说明见 [可迁移 Codex 全局配置](codex-profile/README.zh.md)。

修改过 `hooks.json` 的入口命令后，必须在 Codex 中重新批准两个 dispatcher。只看到 `user_prompt_submit:0:0` 的旧信任记录并不代表新命令已受信任；安装器不会复制或伪造 `trusted_hash`。

### 其他项目如何使用

安装完成后，这套用户级配置会被同一台电脑上的其他 Codex 项目共同使用。项目级 `AGENTS.md`、`CONTEXT.md` 和 `DESIGN.md` 仍可提供项目语义，但 Skill 统一从全局目录加载，项目 Skill 不会被注册表扫描。

`gh auth login` 只代表该电脑上的 GitHub CLI 已登录当前账号，不代表 Agent 可以在没有任务授权时任意创建仓库。用户明确要求创建或发布项目，或项目既定工作流明确要求交付时，`method-github-delivery` 才执行 commit、push 或创建私有仓库。新项目可使用 `$start-new-project` 或 `./scripts/new-project.ps1` 创建。

### 以后修改方法论并同步到 GitHub

1. 通过 `$manage-global-methodology` 修改中文唯一源并发布。
2. 等待发布器完成翻译、备份、生成、索引更新和完整性校验。
3. 在本仓库运行：

```bash
./scripts/deploy-codex-profile-mac.sh
./scripts/test-codex-profile-mac.sh
```

4. 检查 diff 和秘密扫描结果后提交并推送到 `codex/high-concurrency-global-routing`，不要合并到 `main`。另一台电脑拉取此分支并重新运行安装脚本即可更新。

安装测试覆盖：一键部署、全新用户目录安装、旧配置备份、非敏感配置合并、macOS Node 路径生成、25个全局 Skills 安装、全局-only 注册表、系统/任务树路由输入、自适应调度契约、Hook 重叠执行和失败回滚。独立调度器测试覆盖 DAG 顺序、4路真实重叠、失败/超时回压、危险任务串行和20路硬上限；完整仓库门禁由 macOS GitHub Actions 执行。

Finder 右键 Quick Action 已纳入 macOS 安装测试，覆盖服务安装、文件夹输入类型、任意工作区部署、重复部署幂等和服务检查。

194最新全量资源、94个有效IDE入口统一、三轮Hook、真实模型/MCP与100路不同查询验收见 [194完整部署](docs/COMPLETE_194_DEPLOYMENT_20261108.zh.md)。此前资源同步与Linux平台边界见 [194全局资源部署](docs/GLOBAL_RESOURCES_194_20261101.zh.md)。

IDE与当前本机Codex的指令、入口元数据预算、全局资源、V5 Hook及独立比对证据见 [配置一致性验收](docs/IDE_CODEX_PARITY_20261104.zh.md)。

实际IDE消费者、100请求、194部署故障和回退边界见 [Mac与194部署验收](docs/MAC_194_DEPLOYMENT_20261101.zh.md)。安装门禁不替代真实模型质量或整机重启验证。

全库 Skill、专家及 MCP 的能力相似、产物交接与互补关系，离线双轮核验、引用盲审、常驻图使用和新资源更新方式见 [全库语义关系](docs/SEMANTIC_RELATIONS.zh.md)。候选相似度不直接证明关系，未通过复核的边不能发布。可迁移关系注册表随全局 Hook 安装，各工作区共用；换电脑后按当地入口指纹绑定，无需重复模型核验。

创建下游项目时，首先修改 `CONTEXT.md` 和 `DESIGN.md`，再用 `$establish-test-strategy` 把 `quality/gates.json` 中的 `planned` 门禁替换为真实命令。PR 检查允许尚在建设中的明确计划；发布检查会拒绝任何仍未配置的必需门禁。

详细流程见 [WORKFLOW.md](WORKFLOW.md)。研究依据见 [外部工程规范与Agent技能调研.md](外部工程规范与Agent技能调研.md)。

用户故事与完整测试层见 [TESTING.md](TESTING.md)。`scripts/check.ps1` 运行 PR profile；`.reports/quality/` 保存结构化结果。GitHub Actions 还提供手动 release readiness 和每周安全基线检查。

公开文档站由 GitHub Pages 部署到 [项目网站](https://guess-guess-who-i-am.github.io/ai-engineering-governance-template/)。设计目录和安装边界见 [DESIGN-SOURCES.md](DESIGN-SOURCES.md)；完整 Agent Runtime 为什么应独立建仓见 [Agent 平台边界](docs/AGENT_PLATFORM_BOUNDARY.md)。

定性门禁通过 OpenAI-compatible Responses API 运行。配置与本地命令见 [qualitative/README.md](qualitative/README.md)；GitHub Actions 只需要 `LLM_API_KEY`、`LLM_BASE_URL` 两个 repository secrets，模型留空并由远程网关选择。

## GitHub 模式

本仓库只存自有治理体系。完整第三方仓库存放在本地 `upstreams/`；若需要在 GitHub 长期跟踪上游，使用 GitHub fork。只有真正成为项目依赖时才使用 submodule 或包管理器接入。

固定版本在 `upstreams.lock.json`；周任务只报告远端漂移，不自动合并上游变化。Kest 保留真实 `.flow.md` 示例和可选 CLI 接入，但因固定版本许可证文件尚未核验，不分发其二进制或源码。

194 同版运行时、项目重启及专家/新 Skill 验收见 [194 配置对齐](docs/IDE_194_PARITY_20261105.zh.md)。

194 长聊天的模型等待、压缩与工具重叠实测见 [长上下文性能诊断](docs/194_LONG_CONTEXT_PERFORMANCE_20261105.zh.md)；只读分析器为 `scripts/profile-codex-session.py`。
