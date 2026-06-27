import { PoolCreated, Buy, Sell } from "../generated/LiquidityPool/LiquidityPool";
import { Pool, Player, Trade } from "../generated/schema";
import { getProtocol, getOrCreateUser, eventId, ZERO, ONE } from "./helpers";

export function handlePoolCreated(event: PoolCreated): void {
  let id = event.params.token.toHexString();
  let pool = new Pool(id);
  pool.player = id; // Player.id == player token address
  pool.reserveToken = event.params.virtualReserveToken;
  pool.reservePickx = event.params.virtualReservePickx;
  pool.createdAt = event.block.timestamp;
  pool.save();

  let player = Player.load(id);
  if (player != null) {
    player.pool = id;
    player.save();
  }
}

export function handleBuy(event: Buy): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let playerId = event.params.token.toHexString();

  let t = new Trade(eventId(event.transaction.hash, event.logIndex));
  t.type = "BUY";
  t.user = user.id;
  t.player = playerId;
  t.pickxIn = event.params.pickxIn;
  t.tokenOut = event.params.tokenOut;
  t.tokenIn = ZERO;
  t.pickxOut = ZERO;
  t.fee = event.params.fee;
  t.referral = event.params.referral;
  t.timestamp = event.block.timestamp;
  t.blockNumber = event.block.number;
  t.txHash = event.transaction.hash;
  t.save();

  let player = Player.load(playerId);
  if (player != null) {
    player.totalBuys = player.totalBuys.plus(ONE);
    player.save();
  }

  // Mirror the contract's reserve update: reservePickx += (pickxIn - fee); reserveToken -= tokenOut.
  let pool = Pool.load(playerId);
  if (pool != null) {
    let netIn = event.params.pickxIn.minus(event.params.fee);
    pool.reservePickx = pool.reservePickx.plus(netIn);
    pool.reserveToken = pool.reserveToken.minus(event.params.tokenOut);
    pool.save();
  }

  let proto = getProtocol();
  proto.totalTrades = proto.totalTrades.plus(ONE);
  proto.save();
}

export function handleSell(event: Sell): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let playerId = event.params.token.toHexString();

  let t = new Trade(eventId(event.transaction.hash, event.logIndex));
  t.type = "SELL";
  t.user = user.id;
  t.player = playerId;
  t.pickxIn = ZERO;
  t.tokenOut = ZERO;
  t.tokenIn = event.params.tokenIn;
  t.pickxOut = event.params.pickxOut;
  t.fee = event.params.fee;
  t.referral = event.params.referral;
  t.timestamp = event.block.timestamp;
  t.blockNumber = event.block.number;
  t.txHash = event.transaction.hash;
  t.save();

  let player = Player.load(playerId);
  if (player != null) {
    player.totalSells = player.totalSells.plus(ONE);
    player.save();
  }

  // Mirror the contract: reserveToken += tokenIn; reservePickx -= gross (= pickxOut + fee).
  let pool = Pool.load(playerId);
  if (pool != null) {
    pool.reserveToken = pool.reserveToken.plus(event.params.tokenIn);
    let gross = event.params.pickxOut.plus(event.params.fee);
    pool.reservePickx = pool.reservePickx.minus(gross);
    pool.save();
  }

  let proto = getProtocol();
  proto.totalTrades = proto.totalTrades.plus(ONE);
  proto.save();
}
