# Codex for DeepSeek Harness

在 DeepSeek Harness 的模型菜单里选择 **Codex · ChatGPT**，沿用本机 Codex CLI 的 ChatGPT 登录和订阅额度。无需给插件填写 API Key。会话、工作区、工具调用和权限审批由 Harness 管理。

[下载安装包](https://github.com/lengsukq/dsh-codex-native/releases/latest) · [模型设置](#模型设置) · [权限](#权限) · [Headless](#headless) · [测试记录](TESTING.md) · [反馈问题](https://github.com/lengsukq/dsh-codex-native/issues)

这是独立的社区插件。模型请求会消耗账号的 Codex 额度。可用模型、思考档位和限额以当前登录账号为准。

## 安装前检查

在运行 Harness 的同一台机器、同一用户环境中执行以下命令。远程使用 Web 时，请在服务端检查。

```sh
dsh --version
codex --version
codex login status
node --version
```

登录状态应包含 `Logged in using ChatGPT`。已经登录就可以直接安装。首次使用 Codex 时，请先通过官方 CLI 的 `codex login` 完成 ChatGPT 登录。仅 API Key 登录不适用。

| 组件 | 已验证环境 |
| --- | --- |
| DeepSeek Harness | 0.3.0-rc.4，Web 和 Headless |
| Codex CLI | 0.179.0，支持实验性的 `isolatedDynamicTools` |
| Node.js | Harness 使用 26.13.1，插件声明支持 `^24.22.3 \|\| >=26.13.1` |
| 操作系统 | macOS Apple Silicon。其他平台尚未完成验证 |

Codex CLI 0.172.0 缺少所需的隔离接口。新版若无法确认工具隔离，插件会停止请求。建议先查看[测试记录](TESTING.md)，再升级生产环境。

## 快速安装

**使用 Web 界面**。从 [Releases](https://github.com/lengsukq/dsh-codex-native/releases/latest) 下载名为 `dsh-codex-native-0.3.0.tgz` 的插件包。在「插件 → 添加插件」中选择或输入本地安装包的绝对路径。安装后，在「已安装插件」中确认 **Codex · ChatGPT** 已启用。远程部署可使用下方终端命令。

**使用终端**。进入保存安装包的目录，按需安装到一个或两个配置。若已从界面安装 Web，跳过对应命令。

```sh
dsh plugin --profile web add "$PWD/dsh-codex-native-0.3.0.tgz"
dsh plugin --profile headless add "$PWD/dsh-codex-native-0.3.0.tgz"
```

如同时下载了 `SHA256SUMS`，可在安装前用 `shasum -a 256 -c SHA256SUMS` 校验。使用本地文件安装时，建议将安装包保存在固定目录，方便包管理器重新安装。

### 发出第一条消息

1. 运行 `dsh web --host 127.0.0.1`。若服务已运行，刷新页面即可。插件未出现时再重启服务。
2. 新建会话，点击输入框下方的模型菜单，展开 **Codex · ChatGPT**，选择账号可用的模型和思考强度。
3. 将权限设为「仅可查看」，发送「请只回复 OK，不调用工具」。收到回复后，再尝试读取工作区里的文件。

安装会增加一个可选提供商，保留原来的默认模型。后续直接运行 `dsh web` 即可。

## 模型设置

打开 **插件 → 已安装插件 → Codex · ChatGPT → 模型可见性**。点击插件名称进入详情页，列表右侧的总开关控制整个插件。

- 关闭不常用模型的开关，再点击「保存更改」。设置会在重启后保留。
- 「撤销更改」放弃尚未保存的修改。「全部显示」需要再点一次保存。
- 隐藏只影响当前 Web 配置中的模型选择器。已选用该模型的会话仍可继续使用，Headless 配置不受影响。显隐设置不能用于访问控制。
- 模型目录缓存约 60 秒。账号新获得的模型默认显示。切换账号后建议重启服务。

<details>
<summary>查看实际设置页截图</summary>

![Codex 模型可见性设置，包含逐模型开关、全部显示和保存更改](docs/models.zh.png)

</details>

## 思考强度与 Fast

默认沿用 Harness 的模型菜单。要使用快捷面板，打开「插件 → 已安装插件 → Codex · ChatGPT」，开启「思考强度快捷面板」并保存。选中 Codex 后，点击输入框旁的滑杆图标；切换到其他提供商后入口自动隐藏。

![思考强度快捷面板](docs/quick.zh.png) ![启用 Fast](docs/fast.zh.png)

- 拖动滑杆或按左右方向键调节思考强度。档位数量、顺序与默认值来自当前模型。
- 点击模型名称，在可见模型间切换。新模型支持时沿用当前档位，否则使用它的默认值。
- 左上角闪电开启或关闭 Fast。只有 CLI 声明支持优先服务的模型才提供该选项。Fast 可能增加额度消耗，实际速度以服务端为准。
- 右上角重置将当前模型恢复到默认思考强度并关闭 Fast。关闭快捷面板仅隐藏入口，不会清除已经选择的 Fast 档位。
- 原生菜单仍可选择带「· Fast」的档位。Headless 例如使用 `reasoningEffort: medium-fast`。切回 `medium` 即为标准速度。插件将选择拆为思考强度和单轮服务层级，不写入 Codex CLI 全局配置。

## 权限

选择 Codex 后，继续使用输入框下方的 Harness 权限菜单。插件只把当前可用工具的定义交给 Codex。模型提出调用请求后，由 Harness 按执行时的会话权限决定是否允许、拒绝或请求审批。

| Web 选项 | Headless 参数值 | 未额外授权时的文件操作 |
| --- | --- | --- |
| 仅可查看 | `read-only` | 可读取允许访问的文件，拒绝写入 |
| 工作区内修改 | `workspace-write` | 允许修改授权工作区，限制工作区外写入 |
| 完全权限 | `danger-full-access` | 可修改工作区外文件，仍受操作系统权限限制 |

Web 工作区由网页中选择的目录决定，可能与启动终端的目录不同。切换权限只影响后续操作。完全权限仅适合可信任务。MCP、外部服务及其账号授权有独立的权限边界，文件只读模式不能阻止所有外部副作用。

## Headless

安装 Headless 插件后，需要为新会话选择 Codex。可以使用以下两种方式。

### 用配置文件选择模型

将下面的内容保存为 `codex-model.yml`。把示例模型和档位换成账号支持的值。

```yaml
- id: agent-default-model
  config:
    provider: codex
    model: gpt-6-luna
    reasoningEffort: medium
```

在目标项目目录运行以下命令。使用 `--json` 可以看到会话 ID、工具调用和最终结果。

```sh
dsh headless --patch "$PWD/codex-model.yml" \
  --permission-mode read-only --approval-policy never --json \
  "读取 README.md，用三句话概括这个项目。"
```

恢复会话时加上 `--session-id` 和先前返回的 ID。已有会话可以保留原模型。这里的 `--patch` 只叠加一次启动配置，不修改 Harness 源码。

### 用快捷命令查询额度和切换模型

将插件包解压到空目录，或在源码仓库根目录执行下方命令。快捷脚本使用 POSIX shell。模型与额度查询也能直接用 Node.js 执行。

```sh
tar -xzf dsh-codex-native-0.3.0.tgz
cd package
PLUGIN="$PWD"
./dsh-codex models
./dsh-codex quota
./dsh-codex setup gpt-6-luna medium
```

| 命令 | 用途 |
| --- | --- |
| `node quota.js --models` | 查询 CLI 实时模型 ID 和支持的思考档位 |
| `node quota.js` | 查看主、次额度窗口的已用百分比和本地重置时间 |
| `./dsh-codex setup` | 检查登录和隔离能力，优先选择可用的 GPT-6-Luna，否则取目录首项 |
| `./dsh-codex setup 模型ID 档位` | 保存快捷命令使用的本地默认值，生成 `*.local.yml` |

然后切换到目标项目目录，执行 `"$PLUGIN/dsh-codex" headless "概括当前项目结构"`。快捷命令不会更改其他项目的全局默认模型。额外的模型专属限额可能没有出现在主、次窗口中。

### Web 剩余额度

在对话中选用 Codex 后，输入框旁会出现双圆环：外圈是 **5h**，内圈是 **Week**。
点击可查看精确百分比和本地时区的重置时间。不需要开启「思考强度快捷面板」。
虚线圆环和详情里的 `—` 表示接口未返回对应窗口，并不表示额度用完。查询超时会提示重试。
额度查询走 Harness 自带的所有者 RPC，浏览器不会接收账号凭证，不要求额外登录或打开新端口。

## 工具、图片与联网搜索

**工具与上下文**。Web、Headless 分别使用自身配置的 MCP、Skills、子代理和权限。Codex CLI 的同名工具与授权不会自动导入。Harness 负责保存会话和压缩上下文，插件重建可见历史。上下文窗口参考 CLI 的模型元数据缓存，缺少缓存时由宿主处理。

**图片**。选择支持图片的模型，通过 Harness 添加图片。插件读取宿主处理后的图片数据。普通文件只传引用，需要授权工具读取内容。当前不直接传入音频或视频。

**搜索**。隔离模式关闭 Codex 内置搜索。已有 Harness 搜索工具可直接使用。若要临时启用第三方 [Exa MCP](https://exa.ai/mcp)，可使用解压目录中的可选配置。请先按上文设置 `PLUGIN`。

```sh
dsh web --host 127.0.0.1 --patch "$PLUGIN/search.yml"
```

Exa 默认关闭。启用后，搜索查询及工具参数会发给 Exa，受其服务条款和限流约束。不要将敏感信息放入查询，谨慎处理来自网页的指令。

## 工作原理与安全边界

```text
Harness 会话 → 模型适配器 → 本机 Codex App Server → ChatGPT 订阅
     ↑              ↓
     └── 工具结果 ← Harness 审批与执行
```

插件通过标准输入输出连接[官方 Codex App Server](https://developers.openai.com/codex/app-server/)。每个模型步骤创建隔离的临时线程，检查提供商、模型和隔离回执。收到第一个工具请求后，插件把它交还给 Harness，下一步再带上工具结果继续推理。

- 登录和凭证刷新由官方 CLI 负责。插件不读取或复制 `auth.json`，也不为模型请求启动本地 HTTP 代理。登录被撤销后，需要在 CLI 恢复登录。
- 本地 CLI 仍拥有运行用户的权限。只使用可信的 Codex 可执行文件、插件和工作区，妥善保管 Web 访问链接。
- 单步启动进程会增加延时。并行工具调用会被拆为逐步规划。较长历史可能增加输入量。工具交接时若用量事件尚未到达，Harness 的统计可能偏低。
- 已验证的范围和未覆盖的情况见 [TESTING.md](TESTING.md)。

## 常见问题

| 现象 | 检查方法 |
| --- | --- |
| 模型菜单里有 Codex，插件页没有设置 | 检查是否仍在使用旧版直接加载 `index.js` 的配置。标准插件包才提供管理页面。 |
| 没有可选模型 | 先检查插件是否开启，尝试「全部显示」并保存，再运行 `codex login status` 和 `node quota.js --models`。 |
| 终端可用，Web 提示 CLI 不存在 | 确认服务使用相同用户和 PATH。可用 `DSH_CODEX_BIN="$(command -v codex)" dsh web` 指定可信的绝对路径。 |
| 隔离检查失败 | 检查 CLI 版本。升级后重试，避免绕过隔离校验。 |
| 写文件被拒绝 | 检查当前会话的工作区、权限和审批策略。优先修正工作区选择。 |
| 出现重复提供商错误 | 检查是否同时启用了标准插件包和旧版 `codex.yml` 或 `headless.yml`。只保留一种注册方式。 |

## 更新与卸载

从旧版手工配置升级时，先备份对应配置的 `cordis.patch.yml`。只移除旧版指向 `index.js` 的 `dsh-codex-native` 插入条目，保留其他插件和设置。再按上方步骤安装标准包。

更新前保留上一版安装包。Web 可在「已安装插件」中关闭或卸载。卸载前，建议先把需要继续使用的会话切回其他提供商。命令行中可按需分别移除。

```sh
dsh plugin --profile web remove dsh-codex-native
dsh plugin --profile headless remove dsh-codex-native
```

## 开发与反馈

```sh
git clone https://github.com/lengsukq/dsh-codex-native.git
cd dsh-codex-native
pnpm install --frozen-lockfile
node --test
pnpm pack
```

离线测试使用模拟 CLI，不消耗订阅额度。真实端到端测试会消耗额度。提交 [Issue](https://github.com/lengsukq/dsh-codex-native/issues) 时，请附上平台、Harness 和 Codex 版本、使用入口、复现步骤和脱敏后的错误。请勿上传凭证、完整会话或带令牌的 Web 链接。

项目采用 [MIT 许可证](LICENSE)。本项目由社区独立维护，与 DeepSeek 和 OpenAI 无官方隶属关系。
