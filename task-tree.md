# LLM Task Graph

> 这个文件是大模型和前端共同维护的任务图。每个项目一棵独立的树。

## ROOT - macOS 全局 Codex 治理配置

- Position: 120,120
- Size: 400,520
- Completion: 进行中
- Problem: 如何把仓库治理配置安装成 macOS 全局 Codex 行为，并让并发、Hook、路由和全部 Skill 真正可用？
- Approach: IDE与Codex共用用户级配置、Skill正文、专家原包及GraphToolCall常驻服务；默认入口元数据和项目指令按Codex有效配置发现。固定提醒每三轮注入，界面保持极简，省去提示性、防御性与科普性文案。独立就绪操作通常成批5–8路，危险或共享写入串行，失败回压；20仅为硬上限。 为避免局部改动破坏原目的，修改前核实实际消费者并区分保留与改变，修改后分别验证原有关键场景和新要求。
- Input: 仓库中的 macOS profile、用户 Codex 目录和现有非敏感配置。
- Output: 全局安装源与194部署验收保留在路由分支；docs/COMPLETE_194_DEPLOYMENT_20261108.zh.md；main恢复证据：https://github.com/guess-guess-who-i-am/ai-engineering-governance-template/pull/31
- Metrics: 一键部署后检查无漂移；全部全局 Skill 与 MCP 可路由；调度测试证明4路真实重叠、依赖顺序正确、失败/超时回压、危险任务串行且峰值不超过20；macOS 全链路测试通过。 修改时原有关键行为与新目标分别经实际消费者验证。
- Notes: 只支持 macOS；20 是硬上限。全局 Skill/MCP 经过 GraphToolCall；跨机重启、远程 HTTP MCP 目录发现尚未实测。本机、194与110默认Terra均通过真实终端工具测试，官方目录已接入；194与110 CLI为0.166.0，110保留xhigh；桌面界面未直接验证。
- CurrentResult: 单份完整图和双语模型继续全局共享；新增构建依赖指纹与批次缓存，实测全量冷/热构建137→48秒。同图2000次对照完整结果一致；修复服务调度与临时worker接管后，真实百路突发两轮均100/100成功，P95为11.56～12.18秒，长输入错峰12.15秒。仍有并发排队、29个语义关系未匹配及既有文档门禁缺口，不能宣称所有长任务已达到秒级。
- RootCauseAnalysis: 查询源码被整体当作建图输入，向量、邻接排序与无效短语检查重复计算，GIL放大并发排队。实机默认服务限制CPU和I/O，临时低优先级worker抢锁后又被直接接管，使终端实验与真实IDE延迟不同。
- CaseStudy:
  - case 1: 全部调用者超时→旧实现仍计算并缓存；新实现最后等待者取消排队任务，运行任务完成后丢弃结果。
  - case 2: 100路压测全成功但内存4.4–5.6GiB→功能与资源边界必须分开验收。
- NextIdea: 用真实长任务日志区分检索排队与模型等待，优先修复首次偏离，并以完整返回和物理内存复验。
- SelectedSkills:

# GraphState
- ChainForceNext: 

- Current: ROOT
- Next: ROOT
- NextPlan: 与 Agent 一起把 ROOT 拆成 3-7 个节点，设置 Current/Next/NextPlan，然后按 llm-task-tree/AGENTS.task-tree.md 逐节点推进。

# Edges

## E1 - 待建立

- Endpoints: ROOT
- LabelOffset:
- Label: 待建立子任务边
- Notes: 拆分子任务后删除或替换本边
