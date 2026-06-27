import "dotenv/config";
import { randomBytes } from "crypto";
import { createPublicClient, http, encodeFunctionData, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bscTestnet } from "viem/chains";
import { toSafeSmartAccount } from "permissionless/accounts";
import { createSmartAccountClient } from "permissionless";
import { createPimlicoClient } from "permissionless/clients/pimlico";
import { entryPoint07Address } from "viem/account-abstraction";
import { keys } from "../constants/keys.js";

export const RPC_URL = keys.RPC_URL;
export const PIMLICO_URL = keys.PIMLICO_URL;

const publicClient = createPublicClient({
  chain: bscTestnet,
  transport: http(RPC_URL),
});

const pimlicoClient = createPimlicoClient({
  transport: http(PIMLICO_URL),
  entryPoint: {
    address: entryPoint07Address,
    version: "0.7",
  },
});

export async function getSmartAccountFromPrivateKey(privateKey, index) {
  const owner = privateKeyToAccount(privateKey);
  const account = await toSafeSmartAccount({
    client: publicClient,
    owners: [owner],
    saltNonce: index,
    entryPoint: {
      address: entryPoint07Address,
      version: "0.7",
    },
    version: "1.4.1",
  });
  console.log("account.address:", account.address, "owner:", owner.address, "privateKey:", privateKey);
  return account;
}

export function generateUserCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return code;
}

export async function sendViaSmartAccount({ account, contractAddress, abi, functionName, args }) {
  // console.log("account:",account,"contractAddress:",contractAddress,"abi:",abi,"functionName:",functionName,"args:",args);
  const smartAccountClient = createSmartAccountClient({
    account,
    chain: bscTestnet,
    bundlerTransport: http(PIMLICO_URL),
    paymaster: pimlicoClient,
    userOperation: {
      estimateFeesPerGas: async () => {
        return (await pimlicoClient.getUserOperationGasPrice()).fast;
      },
    },
    // userOperation: { 
    //     estimateFeesPerGas: async () => { 
    //         return { 
    //             maxFeePerGas: 0n, 
    //             maxPriorityFeePerGas: 0n
    //         } 
    //     } 
    // }
  });

  const callData = encodeFunctionData({ abi, functionName, args });

  const txHash = await smartAccountClient.sendTransaction({
    account,
    to: contractAddress,
    value: 0n,
    data: callData
  });

  return { txHash, smartAccountAddress: account.address };
}

export async function sendViaSmartAccount1({ account, contractAddress, abi, functionName, args }) {
  try {
    const smartAccountClient = createSmartAccountClient({
      account,
      chain: bscTestnet,
      bundlerTransport: http(PIMLICO_URL),
      paymaster: pimlicoClient,
      userOperation: {
        estimateFeesPerGas: async () => {
          return (await pimlicoClient.getUserOperationGasPrice()).fast;
        },
      },
    });

    const callData = encodeFunctionData({ abi, functionName, args });

    const txHash = await smartAccountClient.sendTransaction({
      account,
      to: contractAddress,
      value: 0n,
      data: callData,
    });

    return { txHash, smartAccountAddress: account.address };
  } catch (err) {
    console.error("❌ sendViaSmartAccount ERROR (raw):", err);
    if (err?.cause) console.error("❌ cause:", err.cause);
    if (err?.details) console.error("❌ details:", err.details);
    if (err?.shortMessage) console.error("❌ shortMessage:", err.shortMessage);
    if (err?.message) console.error("❌ message:", err.message);
    if (err?.meta) console.error("❌ meta:", err.meta);
    throw err;
}
}

export async function approveTokens({ account, contractAddress }) {
  const smartAccountClient = createSmartAccountClient({
    account,
    chain: bscTestnet,
    bundlerTransport: http(PIMLICO_URL),
    paymaster: pimlicoClient,
    userOperation: {
      estimateFeesPerGas: async () => {
        return (await pimlicoClient.getUserOperationGasPrice()).fast;
      },
    },
  });

  const approveData = encodeFunctionData({
    abi: parseAbi(["function approve(address spender, uint256 amount) external returns (bool)"]),
    functionName: "approve",
    args: [
      contractAddress,
      BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"),
    ],
  });

  const txHash = await smartAccountClient.sendTransaction({
    calls: [
      {
        to: keys.USDT_TOKEN,
        value: 0n,
        data: approveData,
      },
    ],
  });

  return {
    txHash,
    smartAccountAddress: account.address,
  };
}

// export async function approveTokens({ account, contractAddress }) {
//   try {
//     console.log("contractAddress:",contractAddress,"account:",account);
//     const smartAccountClient = createSmartAccountClient({
//       account,
//       chain: bscTestnet,
//       bundlerTransport: http(PIMLICO_URL),
//       paymaster: pimlicoClient,
//       userOperation: {
//         estimateFeesPerGas: async () => {
//           return (await pimlicoClient.getUserOperationGasPrice()).fast;
//         },
//       },
//     });

//     const approveData = encodeFunctionData({
//       abi: parseAbi(["function approve(address spender, uint256 amount) external returns (bool)"]),
//       functionName: "approve",
//       args: [
//         contractAddress,
//         BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"),
//       ],
//     });

//     const txHash = await smartAccountClient.sendTransaction({
//       calls: [
//         {
//           to: keys.USDT_TOKEN,
//           value: 0n,
//           data: approveData,
//         },
//       ],
//     });

//     return {
//       txHash,
//       smartAccountAddress: account.address,
//     };
//   } catch (err) {
//     console.error("❌ approveTokens ERROR (raw):", err);

//     if (err?.cause) console.error("❌ cause:", err.cause);
//     if (err?.details) console.error("❌ details:", err.details);
//     if (err?.shortMessage) console.error("❌ shortMessage:", err.shortMessage);
//     if (err?.message) console.error("❌ message:", err.message);
//     if (err?.meta) console.error("❌ meta:", err.meta);

//     throw err;
//   }
// }

export async function getAllowance({ token, owner, spender }) {
  const allowance = await publicClient.readContract({
    address: token,
    abi: parseAbi([
      "function allowance(address owner, address spender) external view returns (uint256)",
    ]),
    functionName: "allowance",
    args: [owner, spender],
  });

  return BigInt(allowance);
}