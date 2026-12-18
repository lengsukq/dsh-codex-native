# 实测记录与安全边界

本轮验证环境为 macOS arm64，Harness 0.3.0-rc.4，终端 Codex CLI 0.179.0。Harness 由外置盘专用 Node 26.13.1 启动，终端默认 Node 26.12.1。只验证这组版本。

## 方案依据

[Harness LLM 接口](https://github.com/deepseek-ai/deepseek-harness/tree/master/packages/llm) 允许插件注册提供商、模型目录和分块推理。参考 [社区提供商实现](https://github.com/zxbingoo/dsh-model-providers) 与[外部引擎插件](https://github.com/WolffyCode/deepseek-harness-plugin) 的接入方式，选择注册宿主模型适配器，保留原会话和权限链。

通过 [官方 App Server](https://developers.openai.com/codex/app-server/) 调用 account/read、model/list、account/rateLimits/read、thread/start、thread/inject_items 和 turn/start。使用 [隔离工具模式](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L158-L161)，要求启动回执明确确认隔离、模型和提供商。旧版 0.172.0 未提供所需协议字段。插件不直接请求私有后端。每步启动独立进程有额外开销，可以避免跨会话复用正在等待工具结果的线程。

## 验收结果

| 项目 | 实测证据 |
| --- | --- |
| 登录和额度 | 升级后保持 ChatGPT 登录，发现 9 个可用模型，读取 300 和 10080 分钟窗口。独立空登录目录拒绝调用。 |
| Web | Playwright 在隔离配置打开本地网页。模型菜单可见，Astra 和 Luna 均完成回答。Luna medium 显示上下文用量。 |
| Headless | 真实 JSON 事件包含工具调用、结果、流式文本和用量。读文件返回随机标记，恢复会话能复述。Luna medium 重测读文件通过。 |
| 权限 | 两个型号的只读写入请求均遭宿主拒绝，目标文件未生成。 |
| MCP、Skills、子代理 | 临时 stdio MCP 返回指定标记。项目 Skill 被加载并返回指定口令。子代理读取文件，主代理等待并返回正确结果。 |
| 搜索 | 单独加载 search.yml 后，经 Harness 调用 Exa MCP，结果含 OpenAI Codex 仓库 URL。 |
| 图片 | 适配器以模拟宿主附件读取器提供实际 PNG，真实模型正确回答绿色。未覆盖 Web 上传全过程。 |
| 离线回归 | node --test 共 15 项。覆盖路由、增量顺序、重复工具请求、未知工具、错误登录、隔离拒绝、失败、取消、历史、图片、模型显隐和异常执行审批拒绝。 |

## 0.2.0 新增验证

- 在隔离的 Web 配置中打开已安装插件，保存隐藏 GPT-5.6-Luna，重启服务后核对模型选择器，GPT-6-Luna 仍在，GPT-5.6-Luna 已隐藏。全部显示后恢复 9 项。禁用再启用通过。
- GPT-6-Luna medium 在同一 Web 会话中先拒绝只读写入，再允许工作区内写入。确认完全权限后成功写入临时工作区外的测试文件，随后切回只读。另一次工作区内修改模式对工作区外写入返回拒绝。
- Headless 在同一会话中依次验证只读拒绝、工作区内成功、工作区外拒绝、完全权限工作区外成功、切回只读拒绝。检查了工具结果与磁盘文件。测试使用独立临时文件和不自动提升权限的审批策略。

## 0.3.0 快捷面板

在独立 Web 配置中验证首次不显示、设置页启用后保存、中文界面滑杆和方向键换档、Luna 型号切换、恢复默认值、闪电开关及真实 Fast 对话。离线测试校验服务层级发现、正常与加速请求参数，以及模拟 CLI 从标准输入收到的实际请求。测试没有测量服务端提速比例或额外用量。

## 0.3.0 Web 额度

- 在隔离的 Harness Web 和 Edge 测试实例中，关闭思考强度快捷面板仍可看到 5h 与 Week；点击显示本地重置时间，Escape 可关闭。仅返回 5h 时，Week 显示「—」。
- 高层浏览器验证使用模拟数据；另用实际登录的 Codex App Server 只读确认返回了 300 与 10080 分钟窗口及重置时间，未发起模型对话。
- 离线回归现为 18 项。Web 使用现有授权 RPC，无新监听端口，只返回两类窗口的剩余比例和时间。

## 安全复核与剩余风险

手工检查进程启动、环境变量、凭证读写、日志、隔离回执和工具交接。使用 Harness 的 Schemastery 配置库，无插件监听端口。子进程不走 shell，过滤常见密钥变量并丢弃标准错误。只读模型元数据缓存。未知 RPC 审批请求拒绝，工具名仅从该步注册映射还原。CLI 仍使用本机用户权限和自己的配置，不能将插件视为操作系统隔离层。宿主和已授权的工具仍可能访问工作区或网络。

真实请求会使用订阅额度。首个工具交回时可能还没有收到官方用量事件，宿主用量统计可能偏低。没有强制让订阅凭证过期，未验证并发刷新、超长上下文压缩、网络重试跨进程去重、所有 Web 审批交互、所有模型或其他操作系统。没有进行独立第三方审计。实验协议升级后应重新执行 setup 和端到端测试。
