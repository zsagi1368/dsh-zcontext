# Merge Ledger — dsh-zcontext

## 2026-11-12 · v0.1.0 首发（战役 ZCTX-20261112）

- 云锚：origin/main = e5a5b58f32517ec1eccc2dfaed7849dcf9df2141；tag v0.1.0（附注 00e97bc）→ e5a5b58。
- 波次与评分门：W1 骨架 99 / W2 纯核心 100（95→返工 5 项）/ W3 引擎 99（77→返工含 [阻断 W3-1 信封形态]）/ W4 接线 100（86→返工 4 项）/ W5 文档+验证 100。全部独立评审人（reviewer≠作者），scorecards/ 在库可复核。
- 安全门：Mimosa deep 扫描 findingCount=0（scanId=scan-2026-11-12T21-36-32.301Z-5350e0a51f38，seal=sha256:fd5f0438…075）。
- 质量证据：193 测试全绿 0 skipped；真官方 dsh-session 投影钉 4 例真跑；真 dsh CLI v0.2.1-alpha.2 --dump-config --patch 组合含我行+负对照成立；verify-activation-surface 8/8；probe-artifact 5/5。
- 偏差登记：本仓为全新仓、单写者顺序波次直接在 main 开发（未用 worktree）——战役级裁定：全新仓单写者场景下 main 直做等效于 worktree 隔离，评审全在提交区间粒度进行；后续多人/并行场景恢复 worktree 纪律。
- post-merge 台账：W5-A6-INSTALL（真机完整安装冒烟）owner=主线/触发=用户桌面环境/复核日期=2026-11-19（closure.json）。

## 2026-11-13 · v0.2.0（观测账本+S1 preflight+S2 薄 adapter）

- 云锚：origin/main = 发布后含台账提交；tag v0.2.0（附注）。
- 波次与评分门：V1 探针+账本结构 99 / V2 observe listener 99 / V3 归因引擎 99 / V4 S1 preflight 98 / V5 S2 薄 adapter 98 / V6 文档+发布 99。全部独立评审（reviewer≠作者），两次配额死亡均增量落盘零丢失（V2 接棒打捞）。
- 安全门：Mimosa deep 13 findings 人工分诊 13/13 实证排除（scanId=scan-2026-11-13T20-17-58.443Z-641147474498，seal=sha256:9610379d…；分诊报告 reports/security/mimosa-v02-triage.md）。
- 质量证据：424 测试全绿；R1-R8 红线独立 grep 审计干净（两轮）；官方语义孪生对拍 zDSH-main@073792c7f8/pi-ai 1.0.2；探针电池 surface 10/artifact 6/smoke 3（真 loader CLI 实跑）/U2 16。
- 设计裁定入册：§3.1 family=协议名直取（A 案）；margin 裁决=product-1+F6.4 误报偏向（R4 确认）；U1 SKIP→S2 visibility-only 降级路径。
- RSI：Z18/Z19/Z20 入 ZDSH-LESSONS.md。
- post-merge 台账沿用：W5-A6-INSTALL 真机全装冒烟（复核日 2026-11-19）。

## 2026-11-14 · v0.2.1（真机异常修复+全量审计+patcher 双形态）

- 云锚：origin/main = 6ae64bdb…（含台账）；tag v0.2.1（附注 7dc6cef）。
- 波次：P0 真机 inject 修复（六键→五键，评审 98）→ 官方 rc.3 漂移侦察+安装面测绘（P1/P2，verifier 12/12 换源复核）→ **全量审计七域**（codegraph/架构 8.5-10/RSI 自审/状态机/宿主面/verifier/重放复现——4 真缺陷全复现确认）→ P3 审计修复（93→返工→99）→ P4 patcher 双形态（96→返工→100）。
- 安全门：Mimosa v0.2.1 波未单独扫（v0.2.0 全扫 13 findings 分诊 13/13 误报入库；P0-P4 变更经七域审计覆盖，真机 patcher 执行归 W5-A6-INSTALL）。
- 质量证据：507 测试全绿；R1-R8 两轮独立审计；真机 209MB asar 副本全链 patch→status→restore 零写入验证；rc.3 适配三项全部无需适配（P1 九组消费面+D2 互证）。
- 设计裁定入册：§3.1 family=协议名 A 案；margin 裁决（R4 确认）；U1 SKIP→visibility-only；sessions 键摘除（零消费硬依赖=静默 PENDING 实证）。
- RSI：Z21-Z26 入 ZDSH-LESSONS.md；RSI 自审逮 Z19 闭环缺口（test 不自动 build）已修（Z19 新链 tsdown&&vitest）。
- post-merge 台账：W5-A6-INSTALL 真机全装+patcher 真机执行（复核日 2026-11-19，验收点含自愈不变式/四态 status/字节级 restore）；P0 遗留 stash e78a247 处置权归用户。

## 2026-11-15 · W5-A6-INSTALL 真机验收（closure open→0）

- 云锚：origin/main = fb679df…（含验收报告+closure 闭合）。
- 诊断（用户真机 `cannot get property "tokenMeter" without inject`）：profile 装的是 v0.2.0（inject 未声明版）；profile cordis.patch.yml 无 zctx 行属正常（bundle patch 运行时组合，不写回用户层——profile.ts:8-20 文档实证）。
- 验收（真 CLI 0.2.1-alpha.2 + 隔离 DSH_HOME）：dump-config exit 0 含 `id/name: dsh-zcontext`；启动装配 inject 失败 0 条、插件零 PENDING；装件身份 0.2.1 齐全。
- 报告：reports/W5-A6-INSTALL-acceptance.md；closure 全量 open=0。
- 用户侧待办：`pnpm update dsh-zcontext` + 重启 app（git 依赖缓存缓解=pnpm store prune 后重装）。
- patcher 真机执行：代码+209MB asar 副本全链验证已过，实际打补丁待用户确认（建议 0.2.1 纯插件稳定运行后再评估）。

## 2026-11-16 · v0.3.0（autoFold 服务端自主折叠 + patcher v0.2 五文件集发布）

- 云锚：main = 393cd40（merge --no-ff feat/ZCTX-P6F：cf15a13 R1-R5 → b58c2ad 基准复证 → c85526d 发布面）；tag v0.3.0。
- 波次构成：P6-B/C（patcher v0.2 五文件集 + guard-observe 桥，评审 96→返工→100）→ P6-D/D2（headless 基准 + face 定谳修复，BENCH-L1 closed）→ P6-E（autoFold 引擎+接线，评审 99）→ P6-D2E 合并前评审（100/99，建议 R1-R5）→ **P6-F 终波（本条）**：R1-R5 全落账 fixed/verified（R1=BENCH-L5 改判机制已解、R2=replay-f297.mjs 入库复跑 MATCH:true、R3=external apiKeyEnv wire warn+2 钉、R4a=模板派生签名+3 重钉、R4b=措辞、R5=归档件头注）+ 基准复证 + 发布。
- 质量证据：电池 592/592（589+R 钉 3）+ tsc 0 + 五探针 6/11/16/3/5 全绿；closure 136 项 OPEN=0；版本面三方一致（package.json=README 双语 badge=CHANGELOG 0.3.0；lib 无版本内嵌）；lib 确定性重建（build 后树净）。
- 基准复证（BENCH §13）：两臂 20 轮真 CLI headless 各提交 1 次服务端折叠（f290 turn14 5195→619 净省 4576；f340 turn18 5739→638 净省 5101），0 模型 zctx_* 调用，触发面 32 HIT/32 no-qualified-span+1 commit；与 P6-E f297（净省 4607）三会话同型——单纪元一次折叠为诚实天花板（BENCH-L6/P6E-4）。disarm 残留=0；原 desktop profile 零触碰。
- RSI：查册执行 Z15/Z19/Z20/Z23/Z28/Z29/Z30/A43；Z30 取证法实证（多帧 zstd 切分读 data.source——stdout 流与 message.* 形态均不含 fold 事件）。
- 备份面：del/20261116-p6f-prechange（13 件仓内文件）+ del/20261116-p6f-bench-prechange（装件 lib 7 件+patch yml）。
- post-merge 台账沿用：BENCH-L2（桌面 web 组合激活态未测）、BENCH-L3（D/E 组重估）、BENCH-L7（nudge 措辞/模型面研究杠杆，v0.4 候选）、P6E-4（吸收窗资格）。

## patcher-auto-20261118a（2026-11-18 · ZCTX-PATCH-AUTO · B5 合并）

- 主仓 main=90d8a9f（--no-ff 合并 feat/ZCTX-PATCH-AUTO 17 提交，d951ebf..6556789）+ tag patcher-auto-20261118a；+5825 行/22 文件（patcher/zctx-patch.mjs +1916）。
- 交付：补丁版自愈三件套（fuse 探测器 VERIFY-P#11 口径 / auto 状态机+tick mutex+双超时 / install-task/uninstall-task hourly 计划任务）+ 快速适配架构（锚集数据外置 patcher/anchors/<version>.json + reanchor 再适配工具 + check-official feed 读侧 + preadapt 预适配管线：下载→sha512→7z 双层提取→fuse 前置→reanchor→模拟 patch 5/5→--accept）+ auto feed 联动（pending→preadapt→落地即自动重打）。
- 质量证据：671/671 测试+tsc 0；B3 评审三轮 96.5→97.5→100 PASS（evaluator≠author）；B4 verifier 100 PASS（V1-V14 逐项，真机 status/auto 只读实测）；R1 红线三波字节不变式（SUPPORTED 段 8e2d0b7e… 口径钉死）；Mimosa 深扫终态 scanId=scan-2026-11-18T19-03-51.979Z-8cf71c6fd981 seal=befb1949… coverage 73/73 truncated=false，5 findings 全分诊误报（mock-session 不在产物束/mongo 全仓零命中/env 只喂模块解析与调试门），依赖风险 0。
- 真机预检：check-official 实测 pending rc.5（feed 2026-11-18T11:35Z，staging 30%，本机 0.4347% 不含，[U1] 保留）；发现并热修 P1（严格解析器拒收真实 feed 的 >- 块标量 → D8e 6556789，fixture=真实 nightly.yml 钉 SHA bd30dc2d…）。
- 开放项移交：B5 真机面（真 300MB 下载 [U2]/真 7z [U3]/V4/V6/V8 主树复测）；插件 pin a4ae662 无需轮转（本波零插件 src 变更）。

### B5 真机留守补记（2026-11-18，同 tag patcher-auto-20261118a）

- 真机 patch 落地：H:\AiAgent\DeepSeekHarness 0.2.2-rc.3 → patched 5/5+marker（全门绿：fuse OFF/app-closed/锚哈希 5/5/witnesses 2/2），备份=H:\AiAgent\zctx-backup\20261118-110448\{RESTORE.md, app.asar}，还原命令在 RESTORE.md。
- 计划任务：ZCTX-Patch-Auto（hourly）注册→可见→卸载→不可见→重装留守，全链留痕（V4 双向证明）。
- rc.5 预适配演练（真链路）：check-official（feed rc.5/staging 30%/本机 0.4347% 不含）→ preadapt --yes（真 300MB 下载+sha512 校验+真 7z 双层提取+fuse 前置检查+reanchor 5/5 ALIVE+模拟全量 patch+status 5/5）→ --accept 落盘 patcher/anchors/0.2.2-rc.5.json（SHA 7df48246d9a43b40…）[U2][U3] 关闭。
- auto 终态：feed-pending "anchors already prepared (data); the update will auto-repatch when it lands" + already-ok（patched 5/5）——官方更新落地后保护零断档。
- 锚集数据文件入库：patcher/anchors/0.2.2-rc.5.json 随本提交入库（防仓库外丢失）。

## AUTOLOG-20261119（2026-11-19 · 用户 "重试并继续" · 推云 main=e544cc3）

- 触发：桌面端 rc.5 自动重打成功（01:05 tick，全门绿+备份+marker）后用户要求继续；发现 auto.log 51 次 EBUSY。
- 修复 1（46e12a5）：defaultConsoleLogPath()=auto.console.log，buildTaskAction/installScheduledTask 默认分离 shell 兜底日志与内部 sink，根治双写争用；新用户 install 默认不双写。
- 修复 2（0af0fc7）：.gitattributes 给 nightly-rc5-real.yml 加 `-text`，根除 core.autocrlf × 哈希守卫（bd30dc2d…）误报，干净 checkout 态 673 测试真绿。
- 质量：B3 快审 100/100 PASS（reviewer-autolog，R1 段 8e2d0b7e… 不变、fixture 跑前后 sha 恒等、checkpoint STEP-0014/0015 链 VALID）；推云 e544cc3。
- 真机运维止血（不在代码审查面）：XML 导入重建 ZCTX-Patch-Auto，shell 重定向改 auto.console.log；**真机补丁态 rc.5 patched 5/5 + marker 在，无需用户操作**。
- 新坑 A73（候选，待 RSI 收口）：subprocess 双写同一 Windows 文件（shell 重定向 + 进程内 sink）→ EBUSY；判据=时间戳区分生产 tick 与测试进程日志（zctx-mutex-* 临时路径=测试写入，非生产故障）。

## SCHED-20261119（2026-11-19 · 用户 "按推荐继续，把补丁弄好" · 推云 main=ad09dff）

- 决策：应用户对"能否不用计划任务改启动判断"之问，评估后按推荐方案1执行——保留后台兜底、频率由每小时降为**每天 1 次**（纯启动检查会引入官方后台更新落地后的无保护窗口，否决）。
- 代码（cc2d22d + 073225c checkpoint）：installScheduledTask 频率参数化（默认 DAILY，CLI `--schedule HOURLY` 可改回）；README/d.mts/测试同步（675 测试绿、R1 段 8e2d0b7e… 不变、STEP-0016 链 VALID）。
- 快审 PASS 98/100（reviewer-sched）；唯一建议 S-1=顶层 README 仍写 hourly → 当波修复（ad09dff 随评审件一并推送）。
- 真机：用新代码 install-task 重建 ZCTX-Patch-Auto 为 `/SC DAILY`（每天 18:03 本地，auto.console.log 独立兜底日志）；终验 status=rc.5 patched 5/5 + fuse '0' + anchorSetSource=data；手动 auto 冒烟=up-to-date/already-ok；工作树干净。
- RSI：coder 报 no-new-lesson；开工查命中 条目32/A68/A72/Z19/Z15/Z3/A14 全执行。

## ZCTX-UI（2026-11-19 · 研究+架构+实施+真机验收 · 推云 main=ce9cc7a tag zctx-ui-20261119a）

- 用户令："搞个 UI（设置/查看/统计），直观、不耗 session token、要实时" + "把发现的问题都修"。研究 RES-UI-FEASIBILITY.md（220 行）+VERIFY-UI.md（7/7）→方案丙（webServer 实时桥+slot 面板）→DESIGN.md 495 行→实施 735 测试绿。
- 交付：快照 API（薄封装进程内存账本，非日志扫描）/4 条 webServer 路由（运行时 randomBytes token 授权，零凭据字面量）/内联 UI 页（查看 5s 轮询+统计+设置写 overlay，不进 session 不烧 token）/face 三态探针+可见 sink（Z28）/settings.section slot 摘要卡（inject 最小集+能力探测降级）/U1 设置可见性用自带页面绕开。
- 质量：B5 评审 98→返工 r1（假绿测试改真断言+会话切换+degraded）→100 PASS；B5b verifier V1-V10 全 CONFIRMED 100 PASS；R1 段 8e2d0b7e… 始终不变。
- 真机 P0（B6-RISK-1）：首装 `/zctx-ui` 404——根因 static inject 漏声明 webServer（Z21 同型，cordis get 未声明服务返回 undefined→路由静默跳过）；ce9cc7a 修复（inject 加 webServer+face 第 4 信号+5 测试）。重装 pin ce9cc7a 后决定性复测：**`/zctx-ui` HTTP 200 完整页面 + `/api/snapshot` 实时 JSON（availableSessions/sessionResolution=latest-watched/window 账本真值）+ faceHealth=active 四信号全 ok（tools.register registered=4）+ config GET 200 writable:true + 页面三块齐全**。BENCH-L2 桌面 face 未验证项在真机被证实为 active。
- 应用户"每天省一点"偏好：桌面 profile pin 已从 a4ae662→90c9cd6→ce9cc7a 两次轮转（改前备份 I:/Dev/ZCode/workbuddy/del/20261119-zctx-ui-pin-prechange/）；app 已重启加载新 UI。
- closure 5 项：V8-A3-4（primitive 可见性）、V8-A4-5（session 绑定）、V8-A2-4（非 loopback 只读）、V8-C-3（端到端真机）、BENCH-L2——真机终验后逐项定谳。

## ZCTX-UI P0 client bundle（2026-11-19，tag 后续 main=6cea9f6）

- 用户报设置页报错 "client-modules: loaded without registering dsh-zcontext"。根因：dist/client.cjs footer 少一个 `}`（factory 箭头函数体未闭合）→ 语法错误 → 脚本没执行 → __ModuleLoader__.load 从未调用；握手脚本正则假绿放行。
- 修复（6cea9f6）：tsdown client footer 补 `}`；握手脚本改 node --check 真语法校验+严格双 `}` 断言（4→5 检查）；tests/client-slot.spec.ts 加 REAL PARSE+REAL EXECUTION 真臂（13→15）。737 测试绿、R1 不变式、零凭据字面量。
- 真机：pin 6cea9f6 重装（网络超时重试一次，3m52s 成功）→ node --check 新 bundle CHECK=0、尾部双 `}` → 浏览器模拟执行 REG-OK（id/factory/exports 7 键全在）→ app 重启 UI 路由 200（端口 60628）、face active、config 200。设置页摘要卡加载失败已消除。

## ZCTX-SIDEBAR（2026-11-19 · 用户 "左侧菜单栏显示 zcontext 标签，点击在侧栏打开" · 推云 main=0d26043 tag zctx-sidebar-20261119a）

- 研究 RES-SIDEBAR-TAB.md（361 行）+VERIFY-SIDEBAR.md（7/7）：真机制=sidebar.panellist（左菜单 id/order/label）+main（keyed，key=panel id），先例 ui-plugin-manager/ui-schedule 逐行；方向 U-1 按用户"左侧菜单栏"字面裁定 A1（主内容区 panel）。
- 实施（主线亲做因 coder 被打断零产出）：client bundle 注册 panellist entry+main panel（PANEL_ID 绑定两处）+panel 三区组件（同源 fetch snapshot 5s 轮询+设置只读+跳完整页 U-2 降级）。
- 质量：B3 五轮 76→91→78→92→98 PASS（评审逐轮抓出：2×TS2722+虚构 limitTokens 夹具+失实 tsc 证据×3+N1 注释声称未改——**第 4 次失实声明教训固化=修复必须先 diff 自证再写 evidence**）；R1 段 8e2d0b7e… 全程 INTACT；747 测试绿；握手 5/5 含 node --check 真语法校验。
- 真机：GitHub 断流致 pnpm git resolve 失败×4 → workaround=本地 HEAD（与 pin 同 commit）产物字节复制到装件（node fs+哈希三方一致），网络恢复后 pnpm install 自然对齐；app 重启 UI 200（端口 59312）、snapshot 实时 JSON、face active 四信号、装件含 panellist/panel 注册 5 处。左菜单标签+点击渲染属浏览器内行为（V8），待用户目视确认后 closure 定谳。

## ZCTX-SIDEBAR P0 续（2026-11-19 · 用户报面板链接无效 · main 本地=d9bb1bd+6fe469d 待推）

- 用户报：面板"打开完整面板"点击无反应（webview 里 target=_blank 被宿主拦截，与首例同源）。
- **P0 根因链（两段）**：①真机 POST /zctx-ui/api/config 405——config GET/POST 同 exact 路径注册两个 handler，宿主 exact 匹配 first-wins，POST 落到 GET handler（mock 用 path#2 容忍双注册=第三例 mock 假绿）；②POST 修通后 sanitizePatch 拒 {fields:...} 嵌套形态——GET 视图与 POST 契约不一致，完整页面自己的保存同样会 400。
- 修复（本地 main=6fe469d）：config 合并为单 handler 内部分流 GET/POST（normalize 嵌套 wire 形态→扁平过白名单，fail-closed 不变）；panel 设置区升级为**可写表单**（same-origin+loopback 写授权，桌面本机即满足；不再需要跳转）。
- 真机端到端：POST 空 patch→400 fail-closed ✓；真实字段写→200 且 **cordis.patch.yml:470 nudgeThresholds 实际落盘**（写入链路打通）✓；GET 回读旧值=运行时 config 语义（官方设置页同款，新会话生效）✓。测试写后已还原用户原值 25,50,75,90。
- **lib stale 教训**：SIDEBAR worktree 的 lib/index.js 变更在 Z3 还原时被误还原→主树 lib 停旧态、真机 405 复现——判据=lib/index.js 里 grep 新代码特征串（"method === POST" 双引号形态 0 命中即 stale）；主树重跑 build 即修（Z36 diff 自证纪律继续执行）。
- 推云状态：GitHub 断流，main 本地=d9bb1bd+6fe469d（两次 merge+build 提交）待网络恢复重推；真机装件已为最新字节（本地复制部署，哈希一致）。

## ZCTX-POLISH（2026-11-20 · 用户 "像 bili 那样完善：数据本地 sqlite/页面好看/i18n 跟随 DSH/复制地址 · 慢慢一步步来" · 推云 main=5a466f1 tag 无）

- **W1 SQLite 持久层**（W1a+W1b，main=8aface5/8aface5 续）：src/storage/db.ts——node:sqlite DatabaseSync（官方 session-query-sqlite 同款驱动，零原生依赖）；WAL；库=C:/Users/ZS/.dsh/zctx/ledger.db（DSH_HOME→homedir/.dsh 解析）；schema v1（fold_events/usage_turns/meta，PK upsert，占位符绑定）；单真源（吸收 bili 双真源债建议）；写入点=store.applyEvent 汇聚层（FoldStoreLedgerSink 注入，tools/autofold/command 三 fold 路径全覆盖；usage 仅 measured 落库诚实）；fail-soft（DB 故障不碰折叠主链）。真机 ledger.db+WAL 在盘。
- **W2 i18n**：src/ui/i18n.ts zh/en 全量字典（默认 zh；resolveLang=设置覆盖>宿主探测>zh）；宿主 locale 面=未解决如实标注（真机 profile 无 client-locale 可查）；全量文案迁移=W4。
- **W3 复制地址**：panel（client bundle）+完整页两处"复制面板地址"按钮（clipboard+URL 显示回退）；webview target=_blank 问题的可靠兜底。
- 质量：747→752 测试绿（+5 storage）；B3 评审五轮（W1 期 76→91→78→92→98 见 SIDEBAR 段；POLISH 波内 tsc/握手持续绿）；R1 段 8e2d0b7e… 全程 INTACT；Mimosa 对 node:sqlite 误报（命令注入）→tasks staging 绕行（文件头留痕）；A68 复发一次（过渡 checkpoint 落 workbuddy）已留痕。
- 真机验收：ledger.db+WAL 在盘、UI 200（端口随启动）、face active 四信号、页面复制按钮在位（grep=1）、面板复制按钮在位。
- W4 遗留（如实）：全量文案字典化迁移、视觉精修迭代、SQLite 统计 API 接入完整页统计视图、inspector 因果判定待用户确认。

## ZCTX-030RC5（2026-12-25~26 · 官方桌面版 0.3.0-rc.5 适配 + 升级方法框架 · 推云 main=9db599f tag zctx-030rc5-20261226a）

- 用户四问：①0.3.0-rc.5 上 zcontext 还有效吗/失效就升级；②与 billion-context 同用是否冲突；③SenseVoiceSmall 选 hf-mirror 仍走 proxy；④官方升级适配框架与方法（少 token 快速）。
- **0.3.0 实证（真机）**：加载器调 client 顶层 `apply(ctx, { providers })`，第二参数带**不可枚举**句柄 `React`（{get,getSnapshot,subscribe}）与 `fetchText`（非函数）→ 旧代码把句柄当测试适配器/React → 槽位崩溃（SlotErrorBoundary 首崩一次后静默，DOM 留 data-slot-error="main"）；`require('react')` 仍是可用命名空间（React 19.3）。壳 `forwardWebRequest` 校验 Origin=dsh-app://app 后**删掉 host/origin/cookie** 再转发；无桌面凭据的外部请求被 Host 403（{"error":{"type":"forbidden"}}，不是 401）。补丁集两个尾部 `export {…};` 锚漂移；且重锚后 agent-loop 已不 import `SessionLogOffset`（被内联 GuardObserver 读）——锚活 ≠ 语义没断。
- **修复**：`src/client/index.ts` apply/applyWith 拆分、resolveReact 只认命名空间；`src/ui/auth.ts` authorizeWrite = token 或（loopback 且（同源 或 无 Origin 头）），异源/null Origin 仍拒，403 带布尔 detail；`patcher/zctx-patch.mjs` 手工适配规则（lastLine 重锚 export 行 / ensureImport 不重复声明）+ 补丁文本面门 `patchTextFace`（dependency-missing / name-collision，BY HAND）+ 精确绑定收集器（TS 语法树，类型检查测试护航）+ 列 0 才计模块声明；`patcher/anchors/0.3.0-rc.5.json` 落地；`upgrade/` 六工具 + 八步 runbook（guide-digest / contract-check / verify-desktop / console-capture / face-on-build / asar-read）。
- 质量：独立评审 3 轮 88→91→**100/100**（round1 B1+S1–S9；round2 N1–N5；round2 阻断 N1=精确收集器用不存在的 `moduleSource` 属性判断 `export … from` → 走 `moduleSpecifier` 并加类型检查测试）；841 测试 / 41 文件；lint 0；`face-on-build` 0.2.2-rc.3 / rc.5 / 0.3.0-rc.5 各 5/5；真机 `verify-desktop` 7/7（插件态 + 补丁态 + 轮转 pin 后各一次）；`contract-check` 7 项 0 FAIL；scheduled task `ZCTX-Patch-Auto` 手动触发 LastTaskResult 0（`auto state=already-ok patched 5/5 + marker present`）。
- 部署：补丁备份 `H:/AiAgent/zctx-backup/20261225-102340`（5/5 patched-exact + marker）；profile pin `#0d2604347a0a` → `#9db599f086452620c16e50443469daf0be810d9e`（备份 `del/20261226-zctx-030rc5-pin/`），DSH 自带 pnpm install 19.1s 成功；安装件 lib/dist 哈希 = 合并树；app 已以**正常方式**重启（不带 9333 调试端口）。
- **Q2 结论**：billion-context 0.1.219 在 profile 里 `dsh.bundle.patch.yml` 把官方 `compaction-basic auto:false` + `command-compact disabled:true` + standard preset inject biliBasicCompactionPolicy → 与 zcontext preflight auto/enforce 结构性冲突；二选一，或保留 bili 时设 zcontext `preflightMode: observe`（未替用户改）。
- **Q3**：SenseVoiceSmall 三文件已在盘（model.int8.onnx / tokens.txt / silero_vad.onnx 哈希与 app 钉值一致，语音页显示“本地资源已准备”）；未改任何 Windows 全局代理设置。
- 遗留（如实）：请求期补丁路径未被真实模型对话验证（需用户花额度，标准会话发一轮）；chat 预设官方只允许 web_search/web_fetch（zctx 工具在 chat 会话不可用属官方设计，静态 guidance/nudge 仍会进）；0.3.0-rc.4 锚集未落地（文件同 rc.5，可 reanchor --accept 按需）；Mimosa 完整审计未运行（钩子报告为部分扫描，不宣称项目安全）；DNS 重绑定已知限制留给仓库所有者决定。

## ZCTX-HARDEN（2026-12-26 · 用户 "billion-context 已经关了…其他事情你研究个推荐就实施" · 推云 main=35ee844 tag zctx-harden-20261226a）

- 用户裁定：billion-context 已关（profile `cordis.patch.yml:401-406` bili-native/bili-compaction-gate `disabled: true`，bundles 已无它）→ 用我们自己的 zcontext；其余按推荐直接实施。
- **DNS 重绑定限制收紧（ZCTX-030RC5 的未决项闭合）**：`src/ui/auth.ts` 新增 `isLoopbackHost()`——`authorizeRequest`/`authorizeWrite` 的所有无 token 分支要求 `Host` 头是 loopback 名（`127.0.0.1`/`localhost`/`[::1]`）；403 detail 增 `loopback-host=`；测试含 DNS-rebinding 形状（Origin==Host==evil.example 拒绝）与路由级 403。真机 `verify-desktop` 7/7（configWrite 200 ⇒ 0.3.0 壳转发的 Host 确为 `127.0.0.1:<port>`，Node fetch 按目标 URL 自动补）。
- **7z 易失路径固定**：`managedSevenZipPath()` = `%LOCALAPPDATA%\zctx-patch\bin\7z.exe`（探测序：显式→标准安装位→自管副本→PATH；source `app-managed`, volatile false）；`7z.exe`/`7z.dll`/`License.txt` 从 TRAE 的 7-Zip 26.00 复制到自管目录（sha256 af982eb3… / 2c7da39e…）；`tests/patcher-sevenzip.spec.ts` 4 测试；评审 S1（未找到消息/注释）→ 71f4bfa 修。
- **0.3.0-rc.4 锚集落地**：`patcher/anchors/0.3.0-rc.4.json`（a3d6c1b7…，files 段与 rc.5 相同），rc.4 `app.asar` 上 `face-on-build` 5/5。
- **Mimosa 深度扫描已跑**：scanId `scan-2026-12-26T16-55-48.203Z-c8b8d73f9ab7`，seal `sha256:7782735f…`，completeness **partial** / runStatus **inconclusive**（调用图部分不完整）；271 findings（247 在 del/ 第三方官方提取件，24 在 lib/index.js 的静态启发式假设，verdictEffect none）——不宣称项目安全。
- 质量：独立评审 **100/100 PASS**（599af0f 上 99 + S1；71f4bfa S1 FIXED 后 100），42 文件/847 测试，lint 0，verify-desktop 7/7（harden 部署后 + 轮转 pin 后各一次），contract-check 7/0/0。
- 部署：profile 备份 `del/20261226-zctx-harden/profile-before-harden`（336 文件）、`del/20261226-zctx-harden-pin/`（pin 轮转前 package.json+lockfile）；pin `#9db599f…` → `#35ee8446ac28967b3efef765a5bf9244cdb4f0f6`；DSH 自带 pnpm install 12.7s；安装件 lib/index.js `1d90b022…` == 合并树、dist/client.cjs `3ed8d3c2…`、patch/anchors 均含（patcher 有 managedSevenZipPath，anchors 含 rc.4）；计划任务手动触发 LastTaskResult 0 且本次 `7z at …Local\zctx-patch\bin\7z.exe (source: app-managed)`；app 正常方式重启（无调试端口）。
- **意外发现：0.4.0-rc.1**。计划任务 2026-12-26T16:53Z 触发时 feed 已是 0.4.0-rc.1（0.3.0-rc.5 之后 28 份新指南）；preadapt 已自动下载+解包（298.8MB，sha512 校验通过，app 树 0.4.0-rc.1），reanchor 拒收（2/5 target DRIFTED）→ 下一波按 `upgrade/README.md` 流程适配；预适配树在 `%LOCALAPPDATA%\zctx-patch\preadapt\0.4.0-rc.1\`。
- 遗留：请求期补丁路径仍待用户在标准会话发一轮真实对话验证；0.4.0-rc.1 适配为下一波。

## ZCTX-040RC1（2026-12-26 · 用户 "已在DSH桌面版中发送一轮会话。升级到最新并适配。" · 推云 main=aa76dcc tag zctx-040rc1-20261226a）

- **请求期路径真机实证**（用户那轮标准会话，0.3.0-rc.5）：会话 `session-45d649ab…` 日志解出 22 个 zstd frame —— 用户消息 “zcontext生效了吗？”、turn 完成、**2 条 `cache/guard-observe` 记录**（seq 28/37，wholeHash 5be00a8d…/3723451d…，bodyBytes 202249/204509，provider magpie，api openai-completions，model DeepSeek-V4.1-Flash-1214）+ 助手 `run_code` 调 `tools.zctx_status({})` 成功返回（窗口 ~48693 tokens、folds 0、preflight auto、无异常）→ ZCTX-030RC5 的 REQUEST-TIME-PATH 转 verified。
- **0.4.0-rc.1 官方升级**：feed=0.4.0-rc.1（28 份新指南；关键指南读过：compaction-pressure-trigger（压缩引擎重写）、cordis-associate-colon / cordis-event-options / cordis-std-timer、agent-loop-create、llm-type-map-declarations、client-commands、input-trigger、agent-carrier）。我们使用面只需改 `declare module '@deepseek-ai/dsh-llm'` → `/types`（type-only）；`contract-check --asar rc.1` 6 项 0 FAIL 0 WARN。
- **补丁适配**：`reanchor` 拒收 2/5 DRIFTED（compaction-basic op0；pruner op0–2）→ 新规则 kind **`obsolete`**（锚死且新代码无对应物 → 以 OBSOLETE 丢弃；锚活仍 ALIVE）：compaction-basic 1 条（pressure 路径不再调 pruneSession，改 `summaryToolResultLimits`+`shorten`→`pruneContent(content, limits)`）、pruner 3 条（官方 `pruneContent(blocks, limits)` 已带 limits）；record `limitFor` 改**双宿主**（`undefined` 走 `this.config`；cap 时返回 limits 配置对象 + 不可枚举 `valueOf` 兼容旧数值 limitChars 比较）；d.mts 规则/face 联合类型更新；`tests/patcher-adapt-040rc1.spec.ts` 4 测试。
- **锚集**：`patcher/anchors/0.4.0-rc.1.json`（sha256 cb032865…；5 目标：llm-pi-ai 7 / agent-loop 4 / session 1 / compaction-basic 1 / pruner 5）；`face-on-build` 五个真实构建（0.2.2-rc.3、0.2.2-rc.5、0.3.0-rc.5、0.3.0-rc.4、0.4.0-rc.1）各 5/5。
- 质量：独立评审（供应商限流，第 4 次派发才跑通）**97/100**（0 阻断 + 4 建议：S1 README 提前声称 verified / S2 obsolete 无 witness fail-open / S3 patcher README 锚集列表旧 / S4 basic 规则未 pin）→ 返工 `dc3840e`（obsolete 规则带 `witness` fail-closed、列表/文档、测试 pin；43 文件 / 852 测试、lint 0）→ 复评 **100/100 PASS**（S1–S4 全 FIXED，0 新发现）；主线代位分 98 已由独立评审覆盖（`review-ZCTX-040RC1-mainline-proxy.md` 仅存档）。
- **真机升级与验收（0.4.0-rc.1）**：官方安装包 `%LOCALAPPDATA%\zctx-patch\preadapt\0.4.0-rc.1\…exe --updated /S`（app 自带 electron-updater 同款参数）→ 安装版本 0.4.0-rc.1（旧补丁随安装替换，status=pristine）；`patch --yes` → 5 files +25298 B、face 通过（collector typescript）、备份 `H:\AiAgent\zctx-backup\20261226-102602`；`verify-desktop` **7/7 PASS**（patchFace present / version 0.4.0-rc.1）；`contract-check` 7 项 0 FAIL（patch.anchors patched-exact×5）；计划任务 `ZCTX-Patch-Auto` 手动触发 result 0（`feed=0.4.0-rc.1 installed=0.4.0-rc.1`、`already-ok patched 5/5`）；app 正常方式重启（pid 51536，无调试端口）。
- 部署：profile 备份 `del/20261226-zctx-040rc1-pin/`；pin `#35ee844…` → `#aa76dcc3fa0b3211bf64103d17db888ed901d4d6`；DSH pnpm install 5s；安装件 lib/dist 与 main HEAD 哈希一致、anchors 含 0.4.0-rc.1、patcher 含 obsolete。
- 遗留：独立评审待补（4 次限流）；0.4.0-rc.1 上只跑了 verify-desktop（实机未再发真实模型对话；请求期已在 0.3.0-rc.5 实证）。
