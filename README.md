<p align="center">
  <img src="icon.svg" width="104" alt="DSH Model Selector" />
</p>

<h1 align="center">dsh-model-selector</h1>

<p align="center"><strong>双栏级联的 DSH 模型选择器</strong></p>

<p align="center">
  <a href="https://github.com/YCHDDZZ/dsh-model-selector/releases"><img src="https://img.shields.io/badge/%E7%89%88%E6%9C%AC-v1.1.1-2563EB?style=flat-square" alt="版本" /></a>
  <a href="#快速开始"><img src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%20%C2%B7%20Linux-0F172A?style=flat-square" alt="平台" /></a>
  <a href="#项目结构"><img src="https://img.shields.io/badge/%E6%9E%B6%E6%9E%84-%E7%BA%AF%20JS%20%C2%B7%20%E6%97%A0%E6%9E%84%E5%BB%BA-334155?style=flat-square" alt="架构" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF-MIT-A16207?style=flat-square" alt="许可" /></a>
</p>

<p align="center">
  <a href="#项目结构">项目结构</a> · <a href="#功能一览">功能一览</a> · <a href="#快速开始">快速开始</a> · <a href="#使用说明">使用说明</a> · <a href="#兼容性">兼容性</a> · <a href="#安全与隐私">安全与隐私</a>
</p>

**dsh-model-selector** 是一个 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/dsh) 插件，把输入框内置的平铺模型选择器替换为**双栏级联**选择器：左栏是当前厂商的模型列表，右栏是 API 厂商列表。点击厂商即切换左栏，鼠标在两栏间移动即可完成选择，没有返回键，也不需要重新打开菜单。

模型目录与选择操作全部走 DSH 内置的会话通道，插件自身不发起网络请求、不存储任何数据。

> [!NOTE]
>
> 这是一个 profile bundle 组合包，安装后**需要重启 DSH** 才能生效（见 [快速开始](#快速开始)）。

## 项目结构

| 文件 | 内容 |
| --- | --- |
| [`client.js`](client.js) | 插件主体：双栏选择器、共享目录服务、`/provider` 与 `/model` 命令、Composer 座位 |
| [`cordis.patch.yml`](cordis.patch.yml) | 组合包补丁：插入插件行，并禁用内置模型选择插件以接管其座位 |
| [`index.js`](index.js) | Host 侧入口（生命周期桩） |
| [`locale/`](locale/) | 中英文文案 |
| [`icon.svg`](icon.svg) / [`docs/DETAIL.md`](docs/DETAIL.md) | 插件图标与详情页 |

## 功能一览

| 分类 | 能力 |
| --- | --- |
| 选择 | 双栏级联：左模型右厂商，点击厂商即切换，当前项打勾 |
| 搜索 | 厂商模型超过 4 个自动出现搜索框，按名称模糊过滤 |
| 命令 | `/provider` 选厂商并加载其默认模型；`/model` 平铺分组选择，两处共享同一份会话状态 |
| 设置 | 右栏底部固定推理等级切换与插件贡献的选项（智能体团队协作等） |
| 状态 | 复用内置目录服务与持久化选择投影，跨命令、跨页面重载保持一致 |

## 快速开始

在 DSH 插件管理页或命令行执行：

```bash
dsh plugin --profile web add github:YCHDDZZ/dsh-model-selector
```

- `--profile web` 按你的实际 profile 名替换
- 安装后**重启 DSH**，组合包会被重新组合进运行时
- 卸载本插件即可恢复 DSH 内置模型选择器

本插件后续会以同名包 `dsh-model-selector` 发布到 npm，发布后可用短包名安装：

```bash
dsh plugin --profile web add dsh-model-selector
```

## 使用说明

1. **输入框座位**：点击输入框中的模型徽章打开双栏面板——左栏选模型，右栏点厂商切换，当前模型打勾。
2. **命令面板**：输入 `/provider` 选择厂商并加载其默认模型；输入 `/model` 使用平铺分组选择。
3. 两处入口共享同一份会话状态，一边切换，另一边即时同步。

## 兼容性

| 组成 | 版本 |
| --- | --- |
| DSH | 0.2.3-alpha.4（`engines.dsh` 声明 `>=0.2.2-rc.5 <0.3.0`） |
| 运行环境 | Windows / Linux 桌面端与 Web 端 |
| Node（开发） | `^22.19.0 \|\| >=24.0.0` |

模型目录接口在 DSH 0.2.3 由 `remote.session.modelCatalog()` 迁到 `remote.models.catalog()`。本插件同时探测这两条通道：旧版本走前者，新版本走后者，任一通道缺失时只在选择器内报错，不会让座位整体消失。

## 安全与隐私

> [!CAUTION]
>
> 本仓库不包含任何 API Key、凭据或会话数据。模型目录通过 DSH 内置会话接口读取，选择操作走内置 `session.selectModel` 通道，插件自身不发起网络请求、不存储任何数据。

- 插件只读取 Host 的模型目录并提交选择，不接触凭据与网络
- 安装时本插件会禁用 DSH 内置的模型选择插件以接管其座位，卸载后自动恢复

## 更新日志

| 版本 | 内容 |
| --- | --- |
| 1.1.1 | 修正 `remote.models` 的取用方式：命名空间是 Cordis 对等服务，未在 `inject` 声明时 `ctx.remote.models` 会抛错，改为先 `ctx.get('remote.models')` 探测（无 inject 限制），再退回属性读取；目录探测失败时错误条带出诊断信息 |
| 1.1.0 | 适配 DSH 0.2.3：模型目录改走 `remote.models.catalog()`，保留 `remote.session.modelCatalog()` 回退；声明 `engines.dsh`；座位/命令注册失败不再连累整个客户端插件（改为角标诊断）；新增离线冒烟测试 `test/smoke.mjs` |
| 1.0.0 | 首个版本：双栏级联选择器、`/model` 与 `/provider` 命令、共享会话目录 |

## 许可

本项目以 [MIT](LICENSE) 发布。
