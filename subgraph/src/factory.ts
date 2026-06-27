import { Bytes } from "@graphprotocol/graph-ts";
import {
  PlayerCreated,
  LeaderboardCreated,
  LeaderboardDistributed,
  packsBought,
  packOpened,
} from "../generated/Factory/Factory";
import { PlayerToken as PlayerTokenTemplate } from "../generated/templates";
import { Player, Leaderboard, PackPurchase, PackOpen } from "../generated/schema";
import { getProtocol, getOrCreateUser, eventId, ZERO, ONE } from "./helpers";

export function handlePlayerCreated(event: PlayerCreated): void {
  let id = event.params.token.toHexString();
  let p = new Player(id);
  p.playerId = event.params.playerId;
  p.name = event.params.name;
  p.symbol = event.params.symbol;
  p.basePrice = event.params.basePrice;
  p.maxMultiplier = event.params.maxMultiplier;
  p.referenceShares = event.params.referenceShares;
  p.ipoStart = event.params.ipoStart;
  p.ipoEnd = event.params.ipoEnd;
  p.ipoCap = event.params.ipoCap;
  p.createdAt = event.block.timestamp;
  p.paused = false;
  p.totalBuys = ZERO;
  p.totalSells = ZERO;
  p.save();

  // Spin up a dynamic data source to index this player token's own events.
  PlayerTokenTemplate.create(event.params.token);

  let proto = getProtocol();
  proto.totalPlayers = proto.totalPlayers.plus(ONE);
  proto.save();
}

export function handleLeaderboardCreated(event: LeaderboardCreated): void {
  let id = event.params.leaderboard.toHexString();
  let lb = new Leaderboard(id);
  lb.startTime = event.params.startTime;
  lb.endTime = event.params.endTime;
  lb.prizePool = event.params.prizePool;
  lb.createdAt = event.block.timestamp;
  lb.distributionRounds = ZERO;
  lb.recipientsTotal = ZERO;
  lb.save();

  let proto = getProtocol();
  proto.totalLeaderboards = proto.totalLeaderboards.plus(ONE);
  proto.save();
}

export function handleLeaderboardDistributed(event: LeaderboardDistributed): void {
  let lb = Leaderboard.load(event.params.leaderboard.toHexString());
  if (lb == null) return;
  lb.distributionRounds = lb.distributionRounds.plus(ONE);
  lb.recipientsTotal = lb.recipientsTotal.plus(event.params.count);
  lb.save();
}

export function handlePacksBought(event: packsBought): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let pp = new PackPurchase(eventId(event.transaction.hash, event.logIndex));
  pp.user = user.id;
  pp.packIds = event.params.packIds;
  pp.amount = event.params.amount;
  pp.timestamp = event.params.timestamp;
  pp.txHash = event.transaction.hash;
  pp.save();
}

export function handlePackOpened(event: packOpened): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let po = new PackOpen(eventId(event.transaction.hash, event.logIndex));
  po.user = user.id;
  po.packId = event.params.packId;

  let players: Bytes[] = [];
  let arr = event.params.players;
  for (let i = 0; i < arr.length; i++) {
    players.push(arr[i]);
  }
  po.players = players;
  po.timestamp = event.params.timestamp;
  po.txHash = event.transaction.hash;
  po.save();
}
