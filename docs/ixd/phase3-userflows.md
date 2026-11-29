# Synra 交互改进 · 用户流程

## 流程一 · 找到设备并配对

```mermaid
flowchart LR
    start[进入设备] --> read{读取成功}
    read -->|失败| retry[显示原因并刷新设备]
    retry --> read
    read -->|成功| scan[扫描设备]
    scan --> result{有可配对设备}
    result -->|没有| help[检查网络，重新扫描]
    help --> scan
    result -->|有| pair[选择设备，核对两端配对码]
    pair --> outcome{接收端决定}
    outcome -->|同意| paired[查看已配对设备，或继续查看插件]
    outcome -->|拒绝、撤回或过期| end[查看结果，返回设备]
```

## 流程二 · 从插件空库到发现

```mermaid
flowchart LR
    open[打开插件] --> read{读取已安装列表}
    read -->|失败| retry[重试读取]
    retry --> read
    read -->|成功且为空| discover[发现更多插件]
    read -->|已有插件| installed[管理已安装插件]
    discover --> registry{已配置来源}
    registry -->|没有| settings[配置并保存来源]
    settings --> discover
    registry -->|已配置| search[搜索，打开预览]
    search --> consent[查看来源，安装后确认权限]
    consent --> done[定位已安装插件，启用后打开]
```

## 流程三 · 处理首页任务

```mermaid
flowchart LR
    start[查看任务] --> state{当前任务状态}
    state -->|多个处理方案| plugin[选择插件和具体动作]
    state -->|待选择设备| choose[选择在线目标]
    state -->|待确认| confirm[确认已经选定的目标]
    plugin -->|已有目标| confirm
    plugin -->|需要目标| choose
    state -->|执行中或已结束| status[查看进度、错误或详情]
    choose --> submit[提交决策]
    confirm --> submit
    submit -->|失败| error[查看对应任务的反馈]
    submit -->|成功| status
```

## 流程四 · 编辑本机名称

```mermaid
flowchart LR
    start[打开通用设置] --> edit[开始重命名，进入输入框]
    edit --> choice{提交还是取消}
    choice -->|取消| entry[返回重命名入口]
    choice -->|提交| save{写入并读回}
    save -->|成功| entry
    save -->|写入失败| edit
    save -->|写入成功，读回失败| check[检查当前值]
    check -->|读回成功| entry
```

## 流程步骤与判断点

| 流程 | 主要操作 | 判断与异常 | 用户可见结果 |
| --- | --- | --- | --- |
| 扫描配对 | 打开设备 → 扫描 → 核对配对码 | 读取与扫描分别反馈，允许停止扫描 | 已配对、拒绝、撤回和过期各自给出结果 |
| 安装插件 | 发现 → 预览 → 安装 → 权限决定 | 缺少来源可进入设置，保留查询词 | 安装后进入授权决策，已安装列表更新 |
| 处理任务 | 找到任务 → 确认候选或拒绝 → 查看结果 | 离线候选不可提交，进行中的任务提供状态 | 每条任务单独反馈提交状态和失败 |
| 重命名 | 打开设置 → 重命名 → 保存或取消 | 空值禁止保存，写入成功后需读回 | 恢复到重命名入口，或就地提供检查操作 |

首页的常用插件、跨端同步和失败恢复详见[整体使用流程改进](./product-workflow.md)。

## 桌面系统流程走查

- 冷启动由安装程序进入主窗口，再从首页开始配对。应用的窗口、托盘和插件页面沿用既有系统入口。
- 可核对的更新链路是插件更新。检查后展示版本和权限差异，自动更新仍受来源、签名与权限策略约束。
