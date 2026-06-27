import {
  UserRegistered,
  DepositRecorded,
  RedeemRecorded,
  ReferralRewardAdded,
  ReferralClaimed,
  LeaderboardRewarded,
} from "../generated/UserManagement/UserManagement";
import { Deposit, Redeem, ReferralReward, LeaderboardReward } from "../generated/schema";
import { getProtocol, getOrCreateUser, eventId, ONE } from "./helpers";

export function handleUserRegistered(event: UserRegistered): void {
  let user = getOrCreateUser(event.params.account, event.block.timestamp, event.transaction.hash);
  user.userId = event.params.userId;
  user.registeredAt = event.block.timestamp;
  user.registeredTx = event.transaction.hash;
  user.referrer = event.params.referrer.toHexString();

  if (event.params.referrer.equals(event.params.account)) {
    // Self-referral (default referrer): mutate the single in-memory copy.
    user.directTeamCount = user.directTeamCount.plus(ONE);
    user.save();
  } else {
    user.save();
    let refUser = getOrCreateUser(event.params.referrer, event.block.timestamp, event.transaction.hash);
    refUser.directTeamCount = refUser.directTeamCount.plus(ONE);
    refUser.save();
  }

  let proto = getProtocol();
  proto.totalUsers = proto.totalUsers.plus(ONE);
  proto.save();
}

export function handleDepositRecorded(event: DepositRecorded): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  user.totalDeposited = user.totalDeposited.plus(event.params.amount);
  user.depositCount = user.depositCount.plus(ONE);
  user.save();

  let d = new Deposit(eventId(event.transaction.hash, event.logIndex));
  d.user = user.id;
  d.amount = event.params.amount;
  d.timestamp = event.params.time;
  d.blockNumber = event.block.number;
  d.txHash = event.transaction.hash;
  d.save();

  let proto = getProtocol();
  proto.totalDeposited = proto.totalDeposited.plus(event.params.amount);
  proto.save();
}

export function handleRedeemRecorded(event: RedeemRecorded): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  user.totalRedeemed = user.totalRedeemed.plus(event.params.amount);
  user.redeemCount = user.redeemCount.plus(ONE);
  user.save();

  let r = new Redeem(eventId(event.transaction.hash, event.logIndex));
  r.user = user.id;
  r.amount = event.params.amount;
  r.timestamp = event.params.time;
  r.blockNumber = event.block.number;
  r.txHash = event.transaction.hash;
  r.save();

  let proto = getProtocol();
  proto.totalRedeemed = proto.totalRedeemed.plus(event.params.amount);
  proto.save();
}

export function handleReferralRewardAdded(event: ReferralRewardAdded): void {
  let trader = getOrCreateUser(event.params.UserAccount, event.block.timestamp, event.transaction.hash);
  let referrer = getOrCreateUser(event.params.referrer, event.block.timestamp, event.transaction.hash);
  referrer.referralRewardReceived = referrer.referralRewardReceived.plus(event.params.amount);
  referrer.save();

  let rr = new ReferralReward(eventId(event.transaction.hash, event.logIndex));
  rr.trader = trader.id;
  rr.referrer = referrer.id;
  rr.amount = event.params.amount;
  rr.timestamp = event.block.timestamp;
  rr.txHash = event.transaction.hash;
  rr.save();
}

export function handleReferralClaimed(event: ReferralClaimed): void {
  let user = getOrCreateUser(event.params.UserAccount, event.block.timestamp, event.transaction.hash);
  user.referralClaimed = user.referralClaimed.plus(event.params.amount);
  user.save();
}

export function handleLeaderboardRewarded(event: LeaderboardRewarded): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  user.leaderboardRewardTotal = user.leaderboardRewardTotal.plus(event.params.amount);
  user.fanPoints = user.fanPoints.plus(event.params.amount);
  user.save();

  let lr = new LeaderboardReward(eventId(event.transaction.hash, event.logIndex));
  lr.user = user.id;
  lr.leaderboard = event.params.leaderboard.toHexString();
  lr.amount = event.params.amount;
  lr.timestamp = event.block.timestamp;
  lr.txHash = event.transaction.hash;
  lr.save();

  let proto = getProtocol();
  proto.totalLeaderboardRewards = proto.totalLeaderboardRewards.plus(event.params.amount);
  proto.save();
}
