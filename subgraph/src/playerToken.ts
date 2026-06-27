import { BuyTokens, SellTokens } from "../generated/templates/PlayerToken/PlayerToken";
import { PlayerTrade } from "../generated/schema";
import { getOrCreateUser, eventId, ZERO } from "./helpers";

export function handleBuyTokens(event: BuyTokens): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let pt = new PlayerTrade(eventId(event.transaction.hash, event.logIndex));
  pt.type = "BUY";
  pt.user = user.id;
  pt.player = event.address.toHexString(); // emitting player token
  pt.amount = event.params.tokenOut;
  pt.pickxOut = ZERO;
  pt.source = event.params.source;
  pt.timestamp = event.block.timestamp;
  pt.txHash = event.transaction.hash;
  pt.save();
}

export function handleSellTokens(event: SellTokens): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let pt = new PlayerTrade(eventId(event.transaction.hash, event.logIndex));
  pt.type = "SELL";
  pt.user = user.id;
  pt.player = event.address.toHexString();
  pt.amount = event.params.tokenIn;
  pt.pickxOut = event.params.pickxOut;
  pt.source = 0;
  pt.timestamp = event.block.timestamp;
  pt.txHash = event.transaction.hash;
  pt.save();
}
