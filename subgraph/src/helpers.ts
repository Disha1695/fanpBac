import { Address, BigInt, Bytes } from "@graphprotocol/graph-ts";
import { Protocol, User } from "../generated/schema";

export const ZERO = BigInt.zero();
export const ONE = BigInt.fromI32(1);
export const PROTOCOL_ID = "fanpick";

export function eventId(txHash: Bytes, logIndex: BigInt): string {
  return txHash.toHexString() + "-" + logIndex.toString();
}

export function getProtocol(): Protocol {
  let p = Protocol.load(PROTOCOL_ID);
  if (p == null) {
    p = new Protocol(PROTOCOL_ID);
    p.totalUsers = ZERO;
    p.totalDeposited = ZERO;
    p.totalRedeemed = ZERO;
    p.totalPlayers = ZERO;
    p.totalLeaderboards = ZERO;
    p.totalLeaderboardRewards = ZERO;
    p.totalTrades = ZERO;
    p.save();
  }
  return p as Protocol;
}

/** Load a User by address, creating a zeroed record if it doesn't exist yet. */
export function getOrCreateUser(addr: Address, timestamp: BigInt, txHash: Bytes): User {
  let id = addr.toHexString();
  let u = User.load(id);
  if (u == null) {
    u = new User(id);
    u.userId = ZERO;
    u.referrer = null;
    u.registeredAt = timestamp;
    u.registeredTx = txHash;
    u.directTeamCount = ZERO;
    u.totalDeposited = ZERO;
    u.totalRedeemed = ZERO;
    u.depositCount = ZERO;
    u.redeemCount = ZERO;
    u.referralRewardReceived = ZERO;
    u.referralClaimed = ZERO;
    u.leaderboardRewardTotal = ZERO;
    u.fanPoints = ZERO;
    u.save();
  }
  return u as User;
}
