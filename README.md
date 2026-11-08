# 区块链技术与应用 · 大作业（路线 B：托管交易 Escrow）

基于 Next.js + Wagmi/Viem 的托管交易前端，直接对接实验三已部署的 Escrow 与 LTFToken 合约。

- 仓库地址：<https://github.com/Mrdot-L/blockchain-course-LTF>
- 必做路线：B（用户前端）
- 加分项：重入攻击挑战

## 1. 功能

| 功能 | 说明 |
| --- | --- |
| 订单列表 | 从链上 `OrderCreated` 事件重建，按区块号与日志序号排序 |
| 创建订单 | 填写卖家、金额（按“个”）、到期分钟数、描述，自动换算 18 位精度与秒级时间戳 |
| 一键付款 | 先 `approve` 给 Escrow，等待交易回执后再 `deposit`，两笔都不允许并行 |
| 确认收货 | 仅买家、且订单为 `Paid` 时显示 |
| 发起争议 | 仅买家或卖家、且订单为 `Paid` 时显示 |
| 仲裁 | 仅当前账户等于 `arbiter`、且订单为 `Disputed` 时显示“判给卖家 / 退给买家” |
| 角色提示 | 页面顶部与订单行显示当前账户在本订单中的角色（买家 / 卖家 / 仲裁人 / 旁观者） |

订单状态：0 Created（待付款）、1 Paid（已付款）、2 Completed（已完成）、3 Refunded（已退款）、4 Disputed（争议中）。

## 2. 环境要求

- Node.js 20 或更高
- Yarn（项目使用 Yarn 3.2.3，可通过 `corepack enable` 启用）
- 浏览器 + MetaMask 插件
- POTOS 测试网：
  - Chain ID：`60600`
  - RPC：`https://rpc-testnet.potos.hk`
  - 区块浏览器：<https://scan-testnet.potos.hk>

## 3. 如何运行

```bash
git clone https://github.com/Mrdot-L/blockchain-course-LTF.git
cd blockchain-course-LTF
yarn install
yarn start
```

打开 <http://localhost:3000/escrow>，点击 Connect Wallet 连接 MetaMask，并把网络切换到 **POTOS Testnet (60600)**。

说明：订单列表按 POTOS 的限制以 **10 个区块为一批**从 Escrow 部署区块开始扫描，首次加载需要几分钟，页面有进度条；扫描结果缓存在当前标签页的 `sessionStorage`，同一标签页刷新不需要重新扫描。新订单由区块轮询增量补充，也可以点“刷新事件”手动补扫。

## 4. 环境变量

路线 B 的运行**不需要任何私钥**，前端只通过 MetaMask 发起签名。

| 变量 | 是否必需 | 用途 |
| --- | --- | --- |
| `__RUNTIME_DEPLOYER_PRIVATE_KEY` | 否 | 仅在用 Hardhat 重新部署合约时需要，只对当前终端有效 |
| `ALCHEMY_API_KEY` | 否 | 仅在使用主网 fork 时需要 |

如需本地重新部署（本作业不要求，日常运行请勿执行，否则合约地址会变化）：

```bash
export __RUNTIME_DEPLOYER_PRIVATE_KEY=0x你的私钥
yarn deploy
```

**仓库中不得出现明文私钥。** `packages/hardhat/hardhat.config.ts` 已移除示例私钥兜底值，未设置环境变量时不会配置任何部署账户。

## 5. 已部署合约（POTOS Testnet，chainId 60600）

| 合约 | 地址 | 区块浏览器 |
| --- | --- | --- |
| Escrow | `0x590709A164Cea83bD007505901b9e3f0A92C66A7` | <https://scan-testnet.potos.hk/address/0x590709A164Cea83bD007505901b9e3f0A92C66A7> |
| LTFToken | `0x0d57c5a19E4214C49d206fCb3b58A65E2c985fC7` | <https://scan-testnet.potos.hk/address/0x0d57c5a19E4214C49d206fCb3b58A65E2c985fC7> |
| 仲裁人（EOA） | `0x565dC13E82d4a9A4BDb3Edb8Cdb67B08f48C9a07` | <https://scan-testnet.potos.hk/address/0x565dC13E82d4a9A4BDb3Edb8Cdb67B08f48C9a07> |

## 6. 交易记录表

| 操作 | 交易哈希 | 区块浏览器链接 | 发起账户 |
| --- | --- | --- | --- |
| 部署 Escrow（实验三） | `0xd7e387d4d2483a3c25cc29592f6c6dcb43b82f14da6414209300e5a814ca3893` | <https://scan-testnet.potos.hk/tx/0xd7e387d4d2483a3c25cc29592f6c6dcb43b82f14da6414209300e5a814ca3893> | `0xdEF7113c271113B69bdE3032a7F6Fe2a263fCAF5` |
| createOrder 订单 3 | `0x193e48a5506b12c80d89befc2c70bb310119e7c864e4ff3f3720af3be380027f` | <https://scan-testnet.potos.hk/tx/0x193e48a5506b12c80d89befc2c70bb310119e7c864e4ff3f3720af3be380027f> | `0xdEF7113c271113B69bdE3032a7F6Fe2a263fCAF5` |
| approve（Escrow 30 LTF） | `0x01f9953845def42ad692e1dc53f1fe9b089619cf67b77561380a11836c845405` | <https://scan-testnet.potos.hk/tx/0x01f9953845def42ad692e1dc53f1fe9b089619cf67b77561380a11836c845405> | `0xdEF7113c271113B69bdE3032a7F6Fe2a263fCAF5` |
| deposit 订单 3 | `0x274402ad6a3c49a7a97177b0e7e513518c98fb71c5be725fcd0c209ae58e2205` | <https://scan-testnet.potos.hk/tx/0x274402ad6a3c49a7a97177b0e7e513518c98fb71c5be725fcd0c209ae58e2205> | `0xdEF7113c271113B69bdE3032a7F6Fe2a263fCAF5` |
| dispute 订单 4 | `0xed23c05301374fa105ace1e6e5d447d6343341de36531aa057d35340bc1511ec` | <https://scan-testnet.potos.hk/tx/0xed23c05301374fa105ace1e6e5d447d6343341de36531aa057d35340bc1511ec> | `0xbfe92fd3064502e0F4218879FFBcEA282775133B` |
| resolve 订单 4（退给买家） | `0x02aa096bd9d18a552a07aff67bc13a482ec2d9e752e7030dfb979430e9e35346` | <https://scan-testnet.potos.hk/tx/0x02aa096bd9d18a552a07aff67bc13a482ec2d9e752e7030dfb979430e9e35346> | `0x565dC13E82d4a9A4BDb3Edb8Cdb67B08f48C9a07` |
| confirm 订单 3 | `0xfdabff4382b2a6fa7b270c5eae00a11ef70c56621232615b9194e10cc1114f69` | <https://scan-testnet.potos.hk/tx/0xfdabff4382b2a6fa7b270c5eae00a11ef70c56621232615b9194e10cc1114f69> | `0xdEF7113c271113B69bdE3032a7F6Fe2a263fCAF5` |
| resolve 失败（路线 A 第 6 步） | — | — | 路线 B 无此步骤 |

## 7. 目录结构（本作业相关）

```text
packages/hardhat/
  contracts/Escrow.sol              托管交易合约
  contracts/LTFToken.sol            ERC20 代币
  test/Escrow.ts                    Escrow 单元测试
  deployments/potos_testnet/        部署记录

packages/nextjs/
  app/escrow/page.tsx               页面入口
  components/escrow/                页面组件（列表、表单、付款、确认、争议、仲裁、角色）
  hooks/useEscrowOrders.ts          OrderCreated 事件重建与缓存
  utils/escrowRole.ts               角色判断
  utils/escrowStatus.ts             状态文字
  contracts/deployedContracts.ts    合约地址与 ABI
```

## 8. 自检

```bash
yarn next:check-types
yarn next:lint
yarn next:build
```

启动后也可以用 `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/escrow` 检查页面是否返回 200。
