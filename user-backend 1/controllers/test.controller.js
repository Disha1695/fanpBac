import { getQueryData_user, getQueryData_football } from "../config/db.js";
import { keys } from "../constants/keys.js";
import { ethers } from "ethers";
import CryptoJS from "crypto-js";
import { UserManagement_ABI } from "../constants/contract_ABI/UserManagement.js";
import { Players_ABI } from "../constants/contract_ABI/Players.js";
import {
  sendViaSmartAccount,
  getSmartAccountFromPrivateKey,
} from "./smartAccounts.js";

const ERC20_ABI = [
  "function balanceOf(address owner) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
];

const ERC20_ABI_VIEM = [
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
];

const PICKX_ABI = [
  "function deposit(uint256 amount) external",
  "function balanceOf(address owner) view returns (uint256)",
];

function decrypt(encrypted) {
  const bytes = CryptoJS.AES.decrypt(encrypted, keys.SECRET_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}

function getWallet(privateKey) {
  const provider = new ethers.JsonRpcProvider(keys.RPC_URL);
  return new ethers.Wallet(privateKey, provider);
}

// Ensure a wallet is registered ON-CHAIN in UserManagement before it can trade.
// Privy signup only writes to tbl_users (DB) — registration on the blockchain is a
// separate step, so we do it lazily here the first time a user trades.
// referrer = ZeroAddress -> the contract falls back to its configured defaultReferrer.
async function ensureRegistered(wallet) {
  const um = new ethers.Contract(keys.USER_CONTRACT, UserManagement_ABI, wallet);

  const existing = await um.users(wallet.address);
  if (existing.userId !== 0n) return existing.userId; // already registered on-chain

  const uid = (await um.totalUsers()) + 1n;
  console.log(`${new Date().toLocaleString()} registering ${wallet.address} on-chain as uid=${uid}...`);
  const tx = await um.register(uid, ethers.ZeroAddress);
  await tx.wait();
  console.log(`${new Date().toLocaleString()} ✅ registered uid=${uid}`);
  return uid;
}

// ---------------------------------------------------------------------------
// buyToken — buy a player token directly via private key (no smart account)
// ---------------------------------------------------------------------------
export const buyToken = async (req, res) => {
  try {
    // source: 1 = pay with PICKX (default), 2 = pay with FanPoints. minAmt = slippage floor.
    const { tokenAddress, tokenAmount, userId, minAmt = 0, source = 1 } = req.body;
    console.log(`${new Date().toLocaleString()} buyToken request:`, { tokenAddress, tokenAmount, userId, minAmt, source });
    if (!tokenAddress || !tokenAmount || !userId) {
      return res.status(400).json({ success: false, message: "tokenAddress, tokenAmount, userId are required" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const wallet = getWallet(decrypt(row.acc_priv_key));

    const bnbBalance = await wallet.provider.getBalance(wallet.address);
    if (bnbBalance === 0n) {
      return res.status(400).json({ success: false, error: "Insufficient BNB for gas fees" });
    }

    // Register on-chain on first trade (buyTokens reverts "Not registered" otherwise).
    await ensureRegistered(wallet);

    const playerToken = new ethers.Contract(tokenAddress, Players_ABI, wallet);

    // For source=1 (pay with PICKX), the LiquidityPool pulls PICKX from the buyer.
    // So the buyer must hold PICKX and approve the LiquidityPool — NOT USDT/the token.
    if (Number(source) === 1) {
      const factoryAddr = await playerToken.factory();
      const factory = new ethers.Contract(
        factoryAddr,
        ["function liquidityPool() view returns (address)"],
        wallet
      );
      const lpAddr = await factory.liquidityPool();

      const pickx = new ethers.Contract(keys.PICKX_CONTRACT, ERC20_ABI, wallet);
      const need = BigInt(tokenAmount);

      const pkBal = await pickx.balanceOf(wallet.address);
      if (pkBal < need) {
        return res.status(400).json({
          success: false,
          message: `Insufficient PICKX balance (have ${pkBal.toString()}, need ${need.toString()})`,
        });
      }

      const pkAllow = await pickx.allowance(wallet.address, lpAddr);
      if (pkAllow < need) {
        const approveTx = await pickx.approve(lpAddr, ethers.MaxUint256);
        await approveTx.wait();
      }
    }

    const tx = await playerToken.buyTokens(BigInt(tokenAmount), BigInt(minAmt), Number(source));
    const receipt = await tx.wait();

    return res.json({ success: true, txHash: receipt.hash });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} buyToken error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// sellToken — sell a player token directly via private key (no smart account)
// ---------------------------------------------------------------------------
export const sellToken = async (req, res) => {
  try {
    // minPickxOut = slippage floor (PICKX the user must receive at minimum).
    const { tokenAddress, tokenAmount, userId, minPickxOut = 0 } = req.body;
    if (!tokenAddress || !tokenAmount || !userId) {
      return res.status(400).json({ success: false, message: "tokenAddress, tokenAmount, userId are required" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const wallet = getWallet(decrypt(row.acc_priv_key));

    const bnbBalance = await wallet.provider.getBalance(wallet.address);
    if (bnbBalance === 0n) {
      return res.status(400).json({ success: false, error: "Insufficient BNB for gas fees" });
    }

    // Register on-chain on first trade (sellTokens reverts "Not registered" otherwise).
    await ensureRegistered(wallet);

    const playerToken = new ethers.Contract(tokenAddress, Players_ABI, wallet);
    const tx = await playerToken.sellTokens(BigInt(tokenAmount), BigInt(minPickxOut));
    const receipt = await tx.wait();

    return res.json({ success: true, txHash: receipt.hash });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} sellToken error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// depositBNB — send native BNB from user's EOA wallet to a destination
// ---------------------------------------------------------------------------
export const depositBNB = async (req, res) => {
  try {
    const { userId, toAddress, amount } = req.body;
    if (!userId || !toAddress || !amount) {
      return res.status(400).json({ success: false, message: "userId, toAddress, amount are required" });
    }
    if (!ethers.isAddress(toAddress)) {
      return res.status(400).json({ success: false, message: "Invalid toAddress" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const wallet = getWallet(decrypt(row.acc_priv_key));
    const amountWei = ethers.parseEther(amount.toString());
    const bnbBalance = await wallet.provider.getBalance(wallet.address);

    if (bnbBalance < amountWei) {
      return res.status(400).json({ success: false, message: "Insufficient BNB balance" });
    }

    const tx = await wallet.sendTransaction({ to: toAddress, value: amountWei });
    const receipt = await tx.wait();

    try {
      await getQueryData_football(
        `INSERT INTO tbl_wallet_transactions (userId, type, amount, token, toAddress, txHash, status)
         VALUES (?, 'deposit', ?, 'BNB', ?, ?, 'completed')`,
        [row.system_account, amount, toAddress, receipt.hash]
      );
    } catch (logErr) {
      console.error("depositBNB log error:", logErr.message);
    }

    return res.json({ success: true, txHash: receipt.hash, from: wallet.address, to: toAddress, amount });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} depositBNB error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// buyPacks — purchase player pack(s) with USDT
// ---------------------------------------------------------------------------
export const buyPacks = async (req, res) => {
  try {
    const { userId, packId, quantity = 1 } = req.body;
    if (!userId || !packId) {
      return res.status(400).json({ success: false, message: "userId, packId are required" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const [pack] = await getQueryData_football(
      `SELECT * FROM tbl_player_packs WHERE id = ? AND isActive = 1`,
      [packId]
    );
    if (!pack) return res.status(404).json({ success: false, message: "Pack not found or inactive" });

    const remaining = (pack.total_quantity || 0) - (pack.sold_quantity || 0);
    if (remaining < quantity) {
      return res.status(400).json({ success: false, message: `Only ${remaining} pack(s) available` });
    }

    const wallet = getWallet(decrypt(row.acc_priv_key));
    const totalCost = ethers.parseUnits((pack.price * quantity).toString(), 18);
    const usdtToken = new ethers.Contract(keys.USDT_TOKEN, ERC20_ABI, wallet);
    const balance = await usdtToken.balanceOf(wallet.address);

    if (balance < totalCost) {
      return res.status(400).json({ success: false, message: "Insufficient USDT balance" });
    }

    // Transfer USDT to platform (factory contract acts as treasury)
    const tx = await usdtToken.transfer(keys.FACTORY_CONTRACT, totalCost);
    const receipt = await tx.wait();

    await getQueryData_football(
      `UPDATE tbl_player_packs SET sold_quantity = sold_quantity + ? WHERE id = ?`,
      [quantity, packId]
    );
    await getQueryData_football(
      `INSERT INTO tbl_pack_purchases (userId, pack_id, quantity, price, txHash, isOpened) VALUES (?, ?, ?, ?, ?, 0)`,
      [row.system_account, packId, quantity, pack.price, receipt.hash]
    );

    return res.json({
      success: true,
      txHash: receipt.hash,
      packId,
      quantity,
      price: pack.price,
      totalCost: ethers.formatUnits(totalCost, 18),
    });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} buyPacks error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// openPacks — open a purchased pack to reveal its player tokens
// ---------------------------------------------------------------------------
export const openPacks = async (req, res) => {
  try {
    const { userId, purchaseId } = req.body;
    if (!userId || !purchaseId) {
      return res.status(400).json({ success: false, message: "userId, purchaseId are required" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const [purchase] = await getQueryData_football(
      `SELECT pp.*, p.player_ids
       FROM tbl_pack_purchases pp
       JOIN tbl_player_packs p ON p.id = pp.pack_id
       WHERE pp.id = ? AND LOWER(pp.userId) = LOWER(?)`,
      [purchaseId, row.system_account]
    );
    if (!purchase) return res.status(404).json({ success: false, message: "Purchase not found" });
    if (purchase.isOpened) return res.status(400).json({ success: false, message: "Pack already opened" });

    const playerIds = Array.isArray(purchase.player_ids)
      ? purchase.player_ids
      : JSON.parse(purchase.player_ids || "[]");

    await getQueryData_football(
      `UPDATE tbl_pack_purchases SET isOpened = 1, openedAt = NOW() WHERE id = ?`,
      [purchaseId]
    );

    return res.json({
      success: true,
      purchaseId,
      packId: purchase.pack_id,
      playerIds,
      quantity: purchase.quantity,
      message: "Pack opened successfully",
    });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} openPacks error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// buyPICKX — deposit USDT into PickX contract to receive PICKX tokens (1:1)
// ---------------------------------------------------------------------------
export const buyPICKX = async (req, res) => {
  try {
    const { userId, amount } = req.body;
    if (!userId || !amount) {
      return res.status(400).json({ success: false, message: "userId, amount are required" });
    }
    if (!keys.PICKX_CONTRACT) {
      return res.status(500).json({ success: false, message: "PICKX_CONTRACT not configured in environment" });
    }

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const wallet = getWallet(decrypt(row.acc_priv_key));
    const amountBN = ethers.parseUnits(amount.toString(), 18);
    const usdtToken = new ethers.Contract(keys.USDT_TOKEN, ERC20_ABI, wallet);
    const balance = await usdtToken.balanceOf(wallet.address);

    if (balance < amountBN) {
      return res.status(400).json({ success: false, message: "Insufficient USDT balance" });
    }

    // Approve PickX contract to pull USDT if allowance is insufficient
    const allowance = await usdtToken.allowance(wallet.address, keys.PICKX_CONTRACT);
    if (allowance < amountBN) {
      const approveTx = await usdtToken.approve(keys.PICKX_CONTRACT, ethers.MaxUint256);
      await approveTx.wait();
    }

    // deposit(amount) mints PICKX 1:1 against USDT
    const pickxContract = new ethers.Contract(keys.PICKX_CONTRACT, PICKX_ABI, wallet);
    const tx = await pickxContract.deposit(amountBN);
    const receipt = await tx.wait();

    return res.json({
      success: true,
      txHash: receipt.hash,
      usdtSpent: amount,
      pickxReceived: amount,
    });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} buyPICKX error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// claimReferralReward — claim referral income from the user contract
// ---------------------------------------------------------------------------
export const claimReferralReward = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: "userId required" });

    const [row] = await getQueryData_user(
      `SELECT id, system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [userId]
    );
    if (!row) return res.status(404).json({ success: false, message: "User not found" });

    const privateKey = decrypt(row.acc_priv_key);
    const smartAccount = await getSmartAccountFromPrivateKey(privateKey, 0n);
    const provider = new ethers.JsonRpcProvider(keys.RPC_URL);
    const token = new ethers.Contract(keys.USDT_TOKEN, ERC20_ABI, provider);
    const balance = await token.balanceOf(smartAccount.address);
    const amountBN = ethers.parseUnits("0.01", 18);
    if (balance < amountBN) return res.status(400).json({ error: "Insufficient funds for gas fees" });

    const result = await sendViaSmartAccount({
      account: smartAccount,
      contractAddress: keys.USER_CONTRACT,
      abi: UserManagement_ABI,
      functionName: "claimReferralIncome",
      args: [],
    });

    return res.json({ success: true, txHash: result.txHash });
  } catch (e) {
    console.error(`${new Date().toLocaleString()} claimReferralReward error:`, e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ---------------------------------------------------------------------------
// setLabel — set a user's label once (if currently NULL)
// ---------------------------------------------------------------------------
export const setLabel = async (req, res) => {
  try {
    const { systemAccount, label } = req.body;
    const account = systemAccount || req.body.smartAccount;
    if (!account || !label) {
      return res.status(400).json({ success: false, message: "systemAccount and label are required" });
    }

    const result = await getQueryData_user(
      `UPDATE tbl_users SET label = ? WHERE system_account = ? AND label IS NULL`,
      [label, account]
    );
    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: "Label already set or account not found" });
    }
    return res.json({ success: true, message: "Label set successfully" });
  } catch (err) {
    console.error(`${new Date().toLocaleString()} setLabel error:`, err);
    return res.status(500).json({ success: false, message: err.message || "Internal Server Error" });
  }
};

// ---------------------------------------------------------------------------
// getPlayerChart — OHLC-ish price series for a player over a range
// ---------------------------------------------------------------------------
export const getPlayerChart = async (req, res) => {
  try {
    const { playerId, range = "W" } = req.query;
    if (!playerId) return res.status(400).json({ success: false, message: "playerId required" });

    let dateFilter, groupBy, selectDateFormat;
    switch (range) {
      case "D":
        dateFilter = "createdAt >= NOW() - INTERVAL 1 DAY";
        groupBy = selectDateFormat = "DATE_FORMAT(createdAt, '%Y-%m-%d %H:00:00')";
        break;
      case "M":
        dateFilter = "createdAt >= NOW() - INTERVAL 30 DAY";
        groupBy = selectDateFormat = "DATE(createdAt)";
        break;
      case "Y":
        dateFilter = "createdAt >= NOW() - INTERVAL 1 YEAR";
        groupBy = selectDateFormat = "DATE_FORMAT(createdAt, '%Y-%m')";
        break;
      case "W":
      default:
        dateFilter = "createdAt >= NOW() - INTERVAL 7 DAY";
        groupBy = selectDateFormat = "DATE(createdAt)";
    }

    const rows = await getQueryData_football(
      `SELECT ${selectDateFormat} AS time,
              AVG(price) AS avgPrice, MIN(price) AS lowPrice, MAX(price) AS highPrice,
              SUM(tokenAmount) AS totalVolume
       FROM tbl_player_trades
       WHERE playerId = ? AND ${dateFilter}
       GROUP BY ${groupBy}
       ORDER BY time ASC`,
      [playerId]
    );

    return res.json({ success: true, range, data: rows });
  } catch (err) {
    console.error("getPlayerChart error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------------------------
// withdraw — transfer USDT out of the user's smart account + log the tx
// ---------------------------------------------------------------------------
export const withdraw = async (req, res) => {
  try {
    const { uid, withdrawAddress, amount } = req.body;
    if (!uid || !withdrawAddress || !amount) {
      return res.status(400).json({ error: "uid, withdrawAddress, amount are required" });
    }
    if (!ethers.isAddress(withdrawAddress)) return res.status(400).json({ error: "Invalid withdraw address" });

    const [wallet] = await getQueryData_user(
      `SELECT system_account, acc_priv_key FROM tbl_users WHERE id = ?`,
      [uid]
    );
    if (!wallet) return res.status(404).json({ error: "Wallet not found" });

    const smartAccountAddress = wallet.system_account;
    const privateKey = decrypt(wallet.acc_priv_key);
    if (!privateKey) return res.status(500).json({ error: "Private key not found for this wallet" });

    const provider = new ethers.JsonRpcProvider(keys.RPC_URL);
    const token = new ethers.Contract(keys.USDT_TOKEN, ERC20_ABI, provider);
    const balance = await token.balanceOf(smartAccountAddress);
    const amountBN = ethers.parseUnits(amount.toString(), 18);
    if (balance < amountBN) return res.status(400).json({ error: "Insufficient funds" });

    const account = await getSmartAccountFromPrivateKey(privateKey, 0n);
    if (account.address.toLowerCase() !== smartAccountAddress.toLowerCase()) {
      return res.status(500).json({ error: "Smart account address mismatch" });
    }

    const result = await sendViaSmartAccount({
      account,
      contractAddress: keys.USDT_TOKEN,
      abi: ERC20_ABI_VIEM,
      functionName: "transfer",
      args: [withdrawAddress, amountBN],
    });

    try {
      await getQueryData_football(
        `INSERT INTO tbl_wallet_transactions (userId, type, amount, token, toAddress, txHash, status)
         VALUES (?, 'withdraw', ?, ?, ?, ?, 'completed')`,
        [smartAccountAddress, amount, keys.USDT_TOKEN, withdrawAddress, result.txHash]
      );
    } catch (logErr) {
      console.error("withdraw log error:", logErr.message);
    }

    return res.json({
      success: true,
      txHash: result.txHash,
      from: smartAccountAddress,
      to: withdrawAddress,
      amount,
    });
  } catch (err) {
    console.error("withdraw error:", err);
    return res.status(500).json({ error: err?.message || "Withdraw failed" });
  }
};
