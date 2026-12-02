# scratch-plugin — 实测与扩展脚手架

本目录是 deepseek-harness 的二次开发起点，不属于仓库跟踪内容（`git status` 里是 untracked）。
它演示三类扩展点，并附带一套**无需 API key** 的端到端实测流程。

## 内容

| 文件 | 作用 |
|---|---|
| `src/my-plugin.ts` | 一个插件同时演示：`ctx.tools.register` 注册模型可见工具、`tools/pre-execute` 策略瀑布、`session/event` 日志观察 |
| `cordis.yml` | patch overlay，把上面的插件插入任意 profile 的插件树（插件路径必须是绝对路径） |
| `raw-log.yml` | patch overlay，把会话日志改成未压缩、未打包的 JSONL，便于直接阅读事件序列 |

## 一次性准备

```bash
corepack prepare pnpm@11.7.0 --activate && pnpm install && pnpm run build
```

`pnpm run build` 三段缺一不可：`build:lib:host`（Typert 加载器读 `lib/*.host.js`）、
`build:lib:client`（Web 客户端模块读 `lib/client.js`）、`build:web`（前端 dist）。
只跑其中一段，启动时会 fail loud 并指名缺失产物。

## 无 key 实测：mock LLM + headless

起一个可编排的 OpenAI 兼容 mock 服务（注意 pnpm 11 下**不要**加 `--`，否则参数被当作 positional）：

```bash
pnpm run mock:llm --port 8123 --api-key mock-key --sequence tool_call_success,success --repeat-last --tool-name greet --tool-arguments '{"name":"Ada"}' --success-text "done"
```

另开一个终端，把 DeepSeek adapter 指向它并跑一次任务：

```bash
DSH_HOME=/tmp/dsh-home DEEPSEEK_BASE_URL=http://127.0.0.1:8123/v1 DEEPSEEK_API_KEY=mock-key pnpm dsh --profile headless --patch ./scratch-plugin/cordis.yml "greet Ada"
```

预期输出（插件的三个扩展点依次命中，最后是模型文本）：

```
[scratch-lab] pre-execute greet
[scratch-lab] session event tool/result
[scratch-lab] session event turn/end
done
```

`--sequence` 是 FIFO 的行为脚本，可用它复现断流、限流、上下文溢出等恢复路径，
完整行为表见 `packages/test-support/llm-mock-server/README.md`。

## Web UI 实测

同一个 patch 不改一个字就能挂到 Web profile：

```bash
DSH_HOME=/tmp/dsh-home DEEPSEEK_BASE_URL=http://127.0.0.1:8123/v1 DEEPSEEK_API_KEY=mock-key pnpm dsh web --patch ./scratch-plugin/cordis.yml
```

**参数顺序有讲究**：`--patch` 是 launcher 层的 flag，必须出现在 web app 自己的 flag 之前。
写成 `dsh web --port 3080 --patch ...` 会失败（`--port` 之后的参数全部透传给 web app，它不认识 `--patch`）。
要同时指定端口，用 `dsh --profile web --patch ./scratch-plugin/cordis.yml --port 3080`。

会话按 `DSH_HOME` 共享：headless 跑过的会话会出现在 Web 侧栏，可以直接续聊。

## 读会话日志

日志默认是 zstd **多帧拼接**，Node 的 `zstdDecompressSync` 只解第一帧，会误以为文件只有 header。
用 `zstd -dc` 或改成未压缩：

```bash
DSH_HOME=/tmp/dsh-home ... pnpm dsh --profile headless --patch ./scratch-plugin/cordis.yml --patch ./scratch-plugin/raw-log.yml "greet Ada"
```

注意 patch 按 id 替换**整个 config**，没有深合并，所以 `raw-log.yml` 必须重述 `root`。

## 查看组合树

```bash
DSH_HOME=/tmp/dsh-home pnpm dsh --profile headless --dump-config
```

打印的每一行都可以被自己的 patch 按 id 覆盖。
