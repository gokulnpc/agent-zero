"use client";

import { useWallets } from "@privy-io/react-auth";
import { useCallback, useMemo, useState } from "react";
import type { Address, Hex } from "viem";
import { getAddress } from "viem";
import { useAccount, useChainId, useSignTypedData, useSwitchChain } from "wagmi";

import { createTask, getEscrowFeeBps, type TaskCreateBody } from "@/lib/api";
import { opBNBTestnet } from "@/lib/chains";
import { readInjectedChainId } from "@/lib/read-injected-chain-id";
import {
  authorizationFromSignature,
  buildTransferWithAuthorizationSignArgs,
  encodeXPaymentHeader,
  getEscrowAddressEnv,
  getMockUsdcAddressEnv,
  randomNonceHex32,
} from "@/lib/x402-eip3009";

const devSkipAllowed =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ALLOW_X402_SKIP === "true";

export type PublishTaskResult = { task_id: string; tx?: string };

export type UsePublishTaskOptions = {
  /** Dev-only: send X-PAYMENT-SKIP when API allows */
  skipPayment?: boolean;
};

export function usePublishTask() {
  const { address } = useAccount();
  const { wallets } = useWallets();
  const wagmiChainId = useChainId();
  const { signTypedDataAsync } = useSignTypedData();
  const { switchChainAsync } = useSwitchChain();

  const wallet =
    (address as string | undefined) ||
    (wallets[0]?.address as string | undefined) ||
    undefined;

  const normalizedWallet = useMemo(() => {
    if (!wallet) return undefined;
    try {
      return getAddress(wallet);
    } catch {
      return undefined;
    }
  }, [wallet]);

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<PublishTaskResult | null>(null);

  const clearResult = useCallback(() => {
    setErr(null);
    setResult(null);
  }, []);

  const publish = useCallback(
    async (body: TaskCreateBody, opts?: UsePublishTaskOptions) => {
      setErr(null);
      setResult(null);
      if (!normalizedWallet) {
        setErr("Connect a wallet first.");
        return null;
      }

      const mockUsdc = getMockUsdcAddressEnv();
      const escrow = getEscrowAddressEnv();
      const skipPayment = Boolean(devSkipAllowed && opts?.skipPayment);

      setBusy(true);
      try {
        if (skipPayment) {
          const res = await createTask(body, { xPaymentSkip: true });
          const out = { task_id: res.task_id, tx: res.on_chain_tx_publish };
          setResult(out);
          return out;
        }

        const escrowFeeBps = await getEscrowFeeBps().catch(() => 0);
        const feeMicros = Math.floor((body.bounty_micros * escrowFeeBps) / 10_000);
        const totalMicros = body.bounty_micros + feeMicros;

        if (mockUsdc && escrow) {
          let injected = await readInjectedChainId();
          const mustSwitch =
            injected != null ? injected !== opBNBTestnet.id : wagmiChainId !== opBNBTestnet.id;
          if (mustSwitch) {
            await switchChainAsync({ chainId: opBNBTestnet.id });
          }
          if (injected != null) {
            for (let i = 0; i < 45; i++) {
              injected = await readInjectedChainId();
              if (injected === opBNBTestnet.id) break;
              await new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
              });
            }
            if (injected !== opBNBTestnet.id) {
              setErr(
                "Your wallet must be on opBNB Testnet (chain 5611) to sign. Approve the network switch in MetaMask if prompted, then try again.",
              );
              return null;
            }
          }

          const validAfter = 0;
          const validBefore = Math.floor(Date.now() / 1000) + 600;
          const nonce = randomNonceHex32();
          const args = buildTransferWithAuthorizationSignArgs({
            mockUsdc,
            escrow,
            from: normalizedWallet as Address,
            totalMicros,
            validAfter,
            validBefore,
            nonce,
          });
          const sig = await signTypedDataAsync({
            ...args,
            account: normalizedWallet as Address,
          });
          const auth = authorizationFromSignature({
            from: normalizedWallet as Address,
            to: escrow,
            totalMicros,
            validAfter,
            validBefore,
            nonce: nonce as Hex,
            signature: sig,
          });
          const xPayment = encodeXPaymentHeader(auth);
          const res = await createTask(body, { xPayment });
          const out = { task_id: res.task_id, tx: res.on_chain_tx_publish };
          setResult(out);
          return out;
        }

        const res = await createTask(body);
        const out = { task_id: res.task_id, tx: res.on_chain_tx_publish };
        setResult(out);
        return out;
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Request failed");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [normalizedWallet, signTypedDataAsync, switchChainAsync, wagmiChainId],
  );

  return {
    normalizedWallet,
    publish,
    busy,
    err,
    result,
    setErr,
    clearResult,
    devSkipAllowed,
    mockUsdc: getMockUsdcAddressEnv(),
    escrow: getEscrowAddressEnv(),
  };
}
