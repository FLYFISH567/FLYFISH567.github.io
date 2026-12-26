---
title: CTF工具安装整理
date: 2025-03-02 00:28:48
updated: 2025-03-18 16:34:57
categories: [学习, 安全]
tags: [CTF, 工具]
description: 换电脑后，先把看代码、跑 Python 和记题解的环境搭好。附一个检查解释器的小例子。
---

旧清单里，VS Code 旁边写着「查看代码工具」，PyCharm 旁边写着「运行脚本工具」。下次换电脑，先把这两件事搞定，再按需要装别的。

## 看代码，记题解

用 [VS Code](https://code.visualstudio.com/download) 打开整道题的文件夹。把题目附件、自己的练习代码和一份 `README.md` 放在一起，回头看题解时就不用再猜当时打开的是哪个文件了。

写题解时，可以先记下这三个问题的答案。

- 题目给了哪些文件？
- 我最开始的判断是什么？
- 哪一步让我改了主意？

## 跑 Python，先看解释器

装好 [Python](https://www.python.org/downloads/) 后，想用 [PyCharm](https://www.jetbrains.com/pycharm/download/) 调试的话，先看一下项目选中了哪个解释器。新建一个 `check_env.py`，在编辑器和终端里各跑一次。

```python
import sys

print(sys.executable)
print(sys.version.split()[0])
```

第一行是正在运行的 Python 路径，第二行是版本号。两个地方即使显示同一个版本，也可能用了不同的虚拟环境。碰到「明明装了包，怎么还找不到」时，先对一下第一行。

## 浏览器和其他工具

浏览器扩展需要时再去 [Chrome 应用商店](https://chromewebstore.google.com/) 找。只想看自己写的页面有没有报错，打开浏览器自带的开发者工具，切到控制台就够了。

旧清单里还记了 Burp Suite 和 AntSword。这里保留名字，专门的实验工具跟日常写代码的环境分开整理。
