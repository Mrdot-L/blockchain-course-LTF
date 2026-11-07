"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeEventLog } from "viem";
import { useBlockNumber, usePublicClient } from "wagmi";
import { useDeployedContractInfo, useSelectedNetwork } from "~~/hooks/scaffold-eth";

/**
 * Escrow 在 POTOS 测试网上的部署区块。
 * POTOS 的 eth_getLogs 一次只能扫 10 个区块，这里按 10 块一批并发查询。
 */
export const ESCROW_DEPLOY_BLOCK = 2_673_020n;
const BLOCKS_BATCH_SIZE = 10n;
const CONCURRENCY = 10;
const MAX_RETRIES = 3;
const CACHE_KEY = "escrow-orders-v1";

export type EscrowOrderCreatedEvent = {
  id: bigint;
  buyer: `0x${string}`;
  seller: `0x${string}`;
  blockNumber: bigint;
  logIndex: number;
  transactionHash: string;
};

export function useEscrowOrders() {
  const selectedNetwork = useSelectedNetwork();
  const publicClient = usePublicClient({ chainId: selectedNetwork.id });
  const { data: deployed } = useDeployedContractInfo({ contractName: "Escrow" });
  const { data: latestBlock } = useBlockNumber({ watch: true, chainId: selectedNetwork.id });

  // 首次加载会把 10 万级区块按 10 块一批扫完，用 sessionStorage 缓存，
  // 避免验收演示时每次刷新都重新扫描。缓存与当前 Escrow 部署绑定。
  // 注意：缓存只在挂载后读取，保证服务端与客户端首次渲染一致（避免 hydration 报错）。
  const [orders, setOrders] = useState<EscrowOrderCreatedEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cacheReady, setCacheReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const ordersRef = useRef<EscrowOrderCreatedEvent[]>([]);
  const latestBlockRef = useRef<bigint | null>(null);
  const lastScannedRef = useRef<bigint | null>(null);
  const scanningRef = useRef(false);
  const mountedRef = useRef(true);

  latestBlockRef.current = latestBlock === undefined ? null : BigInt(latestBlock);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const restored: EscrowOrderCreatedEvent[] = (parsed.orders ?? []).map((item: any) => ({
          id: BigInt(item.id),
          buyer: item.buyer,
          seller: item.seller,
          blockNumber: BigInt(item.blockNumber),
          logIndex: Number(item.logIndex),
          transactionHash: item.transactionHash,
        }));

        if (restored.length > 0) {
          ordersRef.current = restored;
          setOrders(restored);
          setIsLoading(false);
        }
        if (parsed.lastScanned) {
          lastScannedRef.current = BigInt(parsed.lastScanned);
        }
      }
    } catch {
      // 缓存损坏时忽略，重新扫描
    }
    setCacheReady(true);
  }, []);

  const scan = useCallback(async () => {
    if (!publicClient || !deployed?.address || !deployed?.abi || latestBlockRef.current === null) return;
    if (scanningRef.current) return;

    scanningRef.current = true;
    setError(null);

    try {
      // 扫到当前最新块；如果扫描期间又出了新块，循环再补一次增量
      while (true) {
        const latest = latestBlockRef.current;
        if (latest === null) break;

        const start = lastScannedRef.current === null ? ESCROW_DEPLOY_BLOCK : lastScannedRef.current + 1n;
        if (start > latest) break;

        const batches: { from: bigint; to: bigint }[] = [];
        for (let from = start; from <= latest; from += BLOCKS_BATCH_SIZE) {
          const to = from + BLOCKS_BATCH_SIZE - 1n;
          batches.push({ from, to: to > latest ? latest : to });
        }

        const found: EscrowOrderCreatedEvent[] = [];
        let done = 0;

        for (let i = 0; i < batches.length; i += CONCURRENCY) {
          const chunk = batches.slice(i, i + CONCURRENCY);

          // 每个 10 块批次最多重试 3 次；仍然失败就抛错，
          // 不推进 lastScanned，避免把失败的区间误当成"没有订单"。
          const fetchLogs = async (batch: { from: bigint; to: bigint }) => {
            let lastError: any;
            for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
              try {
                return await publicClient.getLogs({
                  address: deployed.address,
                  fromBlock: batch.from,
                  toBlock: batch.to,
                });
              } catch (e) {
                lastError = e;
                await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
              }
            }
            throw lastError;
          };

          const logsByBatch = await Promise.all(
            chunk.map(batch =>
              fetchLogs(batch).catch(e => {
                throw new Error(
                  `读取区块 ${batch.from.toString()}–${batch.to.toString()} 失败：${
                    e?.shortMessage ?? e?.message ?? "Unknown error"
                  }`,
                );
              }),
            ),
          );

          logsByBatch.forEach(logs => {
            logs.forEach(log => {
              try {
                const decoded = decodeEventLog({
                  abi: deployed.abi as any,
                  data: log.data,
                  topics: log.topics as any,
                }) as any;

                if (decoded.eventName !== "OrderCreated") return;

                found.push({
                  id: BigInt(decoded.args.id),
                  buyer: decoded.args.buyer,
                  seller: decoded.args.seller,
                  blockNumber: BigInt(log.blockNumber ?? 0n),
                  logIndex: Number(log.logIndex ?? 0),
                  transactionHash: log.transactionHash,
                });
              } catch {
                // 非 OrderCreated 事件或 ABI 解码失败，直接跳过
              }
            });
          });

          done += chunk.length;
          if (mountedRef.current && batches.length > 0) {
            setProgress(Math.round((done / batches.length) * 100));
          }
        }

        lastScannedRef.current = latest;

        const mergedOrders = (() => {
          const merged = new Map<string, EscrowOrderCreatedEvent>();
          [...ordersRef.current, ...found].forEach(item => {
            merged.set(`${item.transactionHash}-${item.logIndex}`, item);
          });
          return [...merged.values()].sort((a, b) =>
            a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1,
          );
        })();

        ordersRef.current = mergedOrders;

        if (mountedRef.current) {
          setOrders(mergedOrders);
          try {
            window.sessionStorage.setItem(
              CACHE_KEY,
              JSON.stringify({
                orders: mergedOrders.map(item => ({
                  ...item,
                  id: item.id.toString(),
                  blockNumber: item.blockNumber.toString(),
                })),
                lastScanned: latest.toString(),
              }),
            );
          } catch {
            // sessionStorage 不可用时忽略
          }
        }

        if (latestBlockRef.current === null || latestBlockRef.current <= lastScannedRef.current) break;
      }
    } catch (e: any) {
      if (mountedRef.current) {
        setError(e?.shortMessage ?? e?.message ?? "读取 OrderCreated 事件失败");
      }
    } finally {
      scanningRef.current = false;
      if (mountedRef.current) setIsLoading(false);
    }
  }, [publicClient, deployed?.address, deployed?.abi]);

  useEffect(() => {
    if (cacheReady) scan();
  }, [scan, latestBlock, cacheReady]);

  return { orders, isLoading, progress, error, rescan: scan };
}
