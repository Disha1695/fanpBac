import { Distributed, RoleSpent } from "../generated/FanPoints/FanPoints";
import { FanPointsDistribution, FanPointsSpend } from "../generated/schema";
import { getOrCreateUser, eventId } from "./helpers";

export function handleDistributed(event: Distributed): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let d = new FanPointsDistribution(eventId(event.transaction.hash, event.logIndex));
  d.user = user.id;
  d.amount = event.params.amount;
  d.defender = event.params.defender;
  d.midfielder = event.params.midfielder;
  d.forward = event.params.forward;
  d.goalkeeper = event.params.goalkeeper;
  d.timestamp = event.block.timestamp;
  d.txHash = event.transaction.hash;
  d.save();
}

export function handleRoleSpent(event: RoleSpent): void {
  let user = getOrCreateUser(event.params.user, event.block.timestamp, event.transaction.hash);
  let s = new FanPointsSpend(eventId(event.transaction.hash, event.logIndex));
  s.user = user.id;
  s.role = event.params.role;
  s.amount = event.params.amount;
  s.timestamp = event.block.timestamp;
  s.txHash = event.transaction.hash;
  s.save();
}
