# 映序 OCR

映序 OCR（Yingxu OCR）是一款免费的浏览器本地文字识别工具。把会议截图、培训课件照片或扫描版 PDF 拖进网页，就能批量提取中英文、搜索关键词并回到原图核对。无需注册，文件和识别结果留在本机。

**[打开网页版](https://yingxu-ocr.pages.dev/)**　·　[使用与部署指南](https://yingxu-ocr.pages.dev/project/)　·　[下载离线版](https://yingxu-ocr.pages.dev/downloads/ocr-offline.zip)　·　[下载静态部署包](https://yingxu-ocr.pages.dev/downloads/ocr-pages.zip)　·　[源码和预构建站点](https://yingxu-ocr.pages.dev/downloads/yingxu-ocr.zip)　·　[SHA-256 校验值](https://yingxu-ocr.pages.dev/downloads/SHA256SUMS)

## 第一次用，怎么安装？

**[打开免费网页版](https://yingxu-ocr.pages.dev/)就能用，无需安装或注册。** 建议在电脑上用新版 Chrome 或 Edge 打开，先用一张普通截图试试。第一次选择文件会下载约 10 MB 的识别引擎和模型，打开 PDF 时再按需下载相关组件。

| 你想做什么 | 选哪个版本 | 怎么开始 |
| --- | --- | --- |
| 将照片或截图转成文字 | [网页版](https://yingxu-ocr.pages.dev/) | 拖入图片，点「开始识别」 |
| 断网也能识别 | [离线版 ocr-offline.zip](https://yingxu-ocr.pages.dev/downloads/ocr-offline.zip) | 解压后用浏览器打开 `index.html`，步骤见下文 |
| 给团队搭建网站 | [部署包 ocr-pages.zip](https://yingxu-ocr.pages.dev/downloads/ocr-pages.zip) | 按[站点部署步骤](#部署自己的站点)发布 |
| 查看代码或自己修改 | [GitHub 仓库](https://github.com/Carlosxiaoqing/yingxu-ocr) | 点 **Code → Download ZIP**，解压后按下文「方法三」在本地预览。修改代码后再[从源码构建](#从源码构建) |

### 离线版怎么打开

1. 联网时下载上表中的 `ocr-offline.zip`。离线包已包含模型和 PDF 组件，无需安装 Python、Node.js 或浏览器插件。
2. **Windows** 上右键点击压缩包，选择「全部解压」。**macOS** 上双击压缩包解压。如果浏览器已经解压，直接找到 `index.html`。
3. 打开新版 Chrome 或 Edge，把解压出的 `index.html` 拖到浏览器里。保存好这个文件，下次断网时也能直接打开。
4. 可以断开网络，拖入一张测试图，点「开始识别」。如果打开后提示资源加载失败，先核对下载的文件名。GitHub 的源码压缩包和 `ocr-pages.zip` 用于开发或部署，双击运行请用离线版。

### 如何把会议照片整理成会后小结

1. 将投屏照片和通知截图传到电脑。手机拍的 HEIC 照片请先转换成 JPEG 或 PNG。每批最多 30 页，单张图片不超过 20 MiB 和 1600 万像素。
2. 把图片一起拖进页面，点「开始识别」。点结果里的文字可以定位原图，先核对人名、时间和数字。反光、手写字或斜拍的内容尤其需要核对。
3. 切到「全部」，勾「附带文件名」。全选时点「复制全部」，只选部分图片时点「复制所选」。如果浏览器不允许复制，点「合并 TXT」保存。
4. 映序 OCR 在浏览器本机提取文字。想让 AI 另做总结，先确认资料允许提供给所用的 AI 服务，按需脱敏，再将文字和下面的提问一起粘贴过去。

> 只根据这些文字写一份简短的会后小结。合并重复照片里的信息，分别列出已确认的决定、谁在什么时候交什么、还有什么需要确认。每条附原文件名，没拍到的内容标为待确认。

要填现有表格时，把表头一并给 AI，请它按列顺序输出一行，以制表符分隔，缺失的字段留空。对照原图核实后，再手动粘贴到表格。照片没有记录的口头决定需要向参会人确认。

## 常见问题

**映序 OCR 可以离线使用吗？** 可以。在线版首次识别需要加载模型，完全断网时请使用内置模型的离线版。识别和打包都在本机完成。

**能在一批截图里找到某个人名吗？** 识别后切换到「全部」，输入人名，点击匹配的文字就能回到对应原图。要让导出的文字也能追溯来源，勾选「附带文件名」。

**能直接生成会议纪要吗？** 映序 OCR 负责提取和核对原文。生成纪要需要另用 AI 工具，具体提问见上面的会议照片示例。

## 直接使用

1. **导入**　拖入文件、点「选择文件」，或按 Ctrl + V 粘贴截图。macOS 使用 ⌘ + V。
2. **跳过重复内容**　点「忽略页眉页脚」，分别点「↑ 页眉」「↓ 页脚」定位，拖橙线或输入百分比。填 0 取消一侧。也可以按住右键拖框，或点「框选忽略区域」再用左键或手指画框。
3. **识别与核对**　点「开始识别」。点击结果文字会定位原图，竖版 PDF 默认适宽。可放大、拖动或点「大屏校对」，按 Esc 返回。
4. **只保存需要的页面**　在「全部」点「清空选择」，勾选缩略图或结果卡片，两边同步。点「合并 TXT」生成一个文件，或点「按图打包 ZIP」为每张图生成同名 TXT。当前页可以单独导出。搜索和折叠只改变显示，导出范围以勾选为准。
5. **换一批文件**　保存结果后点「新一轮识别」。刷新或关闭页面也会清空当前工作。

### 忽略框的两种用法

| 需求 | 操作 | 调整后 |
| --- | --- | --- |
| 去掉整行页眉、页脚或页码 | 默认过滤。单个框覆盖一个文字块至少一半时，整块从结果、搜索和导出中移除 | 移动、删除或撤销框后立即更新 |
| 跳过一行中的部分字段 | 完整框住该字段，勾选「识别前遮挡」，再开始识别 | 修改框后需重新识别才能恢复被遮住的内容 |

忽略框作用于同一批中所有宽高比相近的页面。不同版式请分批处理，特别留意首页和末页。遮挡只作用于识别用的副本，原文件和预览仍保留原文，请勿用它给文件脱敏。

### 支持范围

| 文件类型 | 限制 |
| --- | --- |
| PNG、JPEG、WebP、BMP | 单张最多 20 MiB、1600 万像素，单边最多 16384 像素 |
| PDF | 单份最多 50 MiB。逐页渲染至长边 1920 像素再识别，不支持加密 PDF |
| CBZ | 单份最多 50 MiB，按文件名自然排序读取支持的图片 |
| 每批 | 图片和文档页合计最多 30 页。文档超出剩余页数时可选连续页码 |

输出为纯文本，不保留表格版式，也不生成可搜索 PDF。适合清晰的横排中英文印刷体。手写、旋转、多栏、低清图片和密集表格可能有误，金额、日期和姓名请对照原件核实。

## 部署自己的站点

这是一个纯静态站点。**发布目录是 `dist/site`**。仓库内已包含可部署文件，首次部署无需安装 Python 或 Node.js。无需数据库、模型服务或平台密钥。

直接上传部署包可跳过克隆步骤。需要项目文件时，可在 GitHub 选择 **Code → Download ZIP** 并解压，或运行以下命令。

```sh
git clone https://github.com/Carlosxiaoqing/yingxu-ocr.git
cd yingxu-ocr
```

GitHub 访问不便时，可从[只读镜像](https://yingxu-ocr.pages.dev/project/)获取完整项目，或运行 `git clone https://yingxu-ocr.pages.dev/yingxu-ocr.git`。

### 方法一 · Cloudflare Pages 直接上传

1. 下载 [ocr-pages.zip](https://yingxu-ocr.pages.dev/downloads/ocr-pages.zip)，保持 ZIP 格式。部署包的根目录有 `index.html`、`data/`、`404.html` 和 `_headers`。若下载了 GitHub 仓库 ZIP，请解压后只上传其中的 `dist/site` 目录。
2. 登录 [Cloudflare](https://dash.cloudflare.com/)，在 Workers & Pages 新建 Pages 项目，选择直接上传或拖放文件。
3. 填写自己的项目名，上传 `ocr-pages.zip`，完成部署。用生成的 HTTPS 地址打开首页。
4. 更新时在同一 Pages 项目创建新部署，上传新版 ZIP。直接上传项目与 Git 集成项目的更新流程不同，请按需要选择。参见 [Direct Upload 官方文档](https://developers.cloudflare.com/pages/get-started/direct-upload/)。

### 方法二 · 从 Git 仓库持续部署

1. 在 GitHub 项目页点 **Fork → Create fork**，或将完整项目提交到你自己的仓库。
2. 登录 Cloudflare，在 **Workers & Pages** 中创建 Pages 项目，选择 **Connect to Git**。连接 GitHub，只授权并选择你自己的项目仓库。
3. 按下表配置，点击 **Save and Deploy**。完成后打开分配的 HTTPS 地址，按文末清单验收。

| 设置项 | 值 |
| --- | --- |
| 生产分支 | `main` 或你的默认分支 |
| 根目录 | 仓库根目录 |
| 框架预设 | None |
| 构建命令 | 留空，若平台要求填写则用 `exit 0` |
| 输出目录 | `dist/site` |

此配置会在你的生产分支收到新提交时自动发布 `dist/site`。修改 `src/` 后请先按下文重新构建，并把更新后的 `dist/site` 一起提交。仅提交源码不会更新页面。请勿将整个仓库、缓存或个人文件设为发布目录。

### 方法三 · 本地预览或自有服务器

在包含 `build.py` 的项目根目录打开终端，使用已安装的 Python 3 启动本地静态服务器。仓库里已有预构建的 `dist/site`，无需先运行 `build.py`。按系统选择一条命令。

**Windows PowerShell**

```powershell
py -m http.server 8080 --bind 127.0.0.1 --directory dist/site
```

**macOS / Linux**

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist/site
```

访问 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。在自己的服务器上，将 `dist/site` 内的文件完整复制到静态站点根目录并启用 HTTPS。不要双击静态部署包里的 HTML，直接双击请使用离线包。

- 保持 `data/parts/` 路径和二进制文件不变，缺失文件应返回 404，避免把 HTML 当成模型数据。
- `_headers` 为 Cloudflare Pages 配置。自有服务器建议让首页每次重新验证，按哈希命名的分块可长期缓存。禁用会改写内联脚本的 HTML 优化功能。
- 站点需允许同源资源、WebAssembly、Blob Worker 和 PDF 用的 Blob 模块。请保留页面自带的内容安全策略。静态站点可独立运行，不依赖本说明开头的下载链接。

## 从源码构建

只在修改程序或需要从头构建时执行。建议 Python 3.11 或 3.12，首次构建需访问 PyPI、npm 和 GitHub 的公开依赖。构建脚本校验引擎、模型及第三方组件的 SHA-256。开发依赖与浏览器运行时分离。

在包含 `build.py` 的目录执行与你的系统对应的一组命令。以下命令直接使用虚拟环境里的 Python，无需修改 PowerShell 执行策略。

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-build.txt
.\.venv\Scripts\python.exe build.py
```

如果已安装 Python 3.11，将第一行的 `-3.12` 改为 `-3.11`。

**macOS / Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-build.txt
.venv/bin/python build.py
```

| 路径 | 内容 |
| --- | --- |
| `src/` | 页面、样式、文件导入、预览、忽略框、识别线程和导出源码 |
| `build.py`、`requirements-build.txt` | 依赖获取、压缩、校验和打包 |
| `dist/site/` | 可直接发布的静态站点 |
| `dist/ocr-pages.zip` | 本次构建的托管平台上传包 |
| `dist/ocr-offline.zip` | 本次构建的单 HTML 离线包 |
| `dist/SHA256SUMS` | 本次构建的两个 ZIP 的校验值 |
| `.cache/` | 仅构建时复用的依赖，不应公开 |

构建会替换 `dist/site` 和 `dist/offline`，请不要在这些生成目录保存自己的文件。验证下载的 ZIP 可使用 PowerShell 的 `Get-FileHash .\ocr-pages.zip -Algorithm SHA256` 或 Linux 的 `sha256sum ocr-pages.zip`，与同一次发布的校验值核对。

### 上线自检和排错

- 用无痕窗口打开 HTTPS 首页，导入两张无敏感信息的图片和一份 PDF，确认识别完成、点击文字能定位、勾选后 TXT 和 ZIP 只包含所选页。
- 加载失败时先确认使用新版 Chrome 或 Edge，地址为 HTTPS 或 localhost。检查 `data/parts/*.bin` 是否返回完整二进制内容。可重试中断的下载，或改用离线版。
- 如果手机内存不足或浏览器卡顿，请减少每批页数并关闭其他占用内存的标签页。识别速度取决于本机性能。
- 如果更新后仍显示旧页面，请强制刷新，并检查 CDN 是否缓存了首页。

## 隐私与授权

识别和打包由浏览器在本机执行。应用不上传文件或识别文本，不接入统计脚本。网页版的托管服务会收到静态资源请求，浏览器可缓存模型分块。完全断网使用请选择离线包。

### 许可证与品牌

- **代码与文档**　映序 OCR 的原创代码和随附文档采用 [MIT 许可证](LICENSE)，允许修改、自行部署、分发和商用。软件副本或其重要部分须保留版权声明和许可声明。
- **品牌与标识**　映序的品牌名称、徽标、应用图标和专用品牌图形的相关权利保留。可以如实注明来源。对外提供自己的服务时，请使用自己的品牌并标明运营方。详见[品牌与标识说明](TRADEMARKS.md)。
- **第三方组件**　PaddleOCR / RapidOCR 模型、ONNX Runtime Web、PDF.js 和 fflate 等依各自许可证使用。

查看[完整许可声明](dist/site/data/licenses.txt)，或在网页版和离线版中点击「使用指南 → 下载完整许可声明」。
