# HSK × Nancy 中文课堂

从学习问卷开始，选择跟 Nancy 上课或自学。课堂包括生词、语法、课文和课后复盘，支持中文、英语和印尼语。跟读反馈为模拟演示，不调用麦克风。

## 本地体验

[下载完整项目](https://github.com/shadow-0085/AIChineseHSK/archive/refs/heads/main.zip)并解压，用 Chrome 打开以下任意一个文件。

| 文件 | 用途 |
| --- | --- |
| `HSK-Nancy-Demo.html` | 单文件离线演示，内含图片、视频和音频，可单独使用 |
| `source/index.html` | 从问卷开始，预览当前源码 |
| `source/part1/index.html` | 直接进入 Nancy 课堂 |

## 修改与打包

在 [source](source/) 中编辑源码及运行时素材，刷新本地的 `source/index.html` 即可预览。根目录的 [assets](assets/) 是单独整理的素材副本。

离线演示是打包时的快照。修改源码后，如需更新它，在项目根目录执行以下命令。需要 Node.js，无需安装额外依赖。

```sh
node source/tools/build-standalone.cjs
```

更多信息见 [使用说明](使用说明.txt)、[课堂功能与测试](source/README.md) 和 [Lucide 图标许可](source/LUCIDE-LICENSE.txt)。
