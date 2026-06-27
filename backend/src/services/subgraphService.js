

import {
  mockContests,
  mockPlayers,
  mockWinners,
  mockPrizes,
} from "../mock/footballData.js";

const SUBGRAPH_URL  = process.env.SUBGRAPH_URL;
const USE_MOCK      = !SUBGRAPH_URL || process.env.USE_MOCK === "true";

if (USE_MOCK) {
  console.log("⚠️  SUBGRAPH: Mock mode — using local test data");
} else {
  console.log("✅  SUBGRAPH: Live mode →", SUBGRAPH_URL);
}

// ─── Core GraphQL query ───────────────────────────────────────────────────────

async function querySubgraph(query, variables = {}) {
  const res = await fetch(SUBGRAPH_URL, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ query, variables }),
  });

  const json = await res.json();

  if (json.errors) {
    throw new Error(`Subgraph error: ${JSON.stringify(json.errors)}`);
  }

  return json.data;
}

// ─── getActiveContests ────────────────────────────────────────────────────────

export async function getActiveContests(limit = 20, skip = 0) {
  if (USE_MOCK) {
    return mockContests
      .filter((c) => c.isActive)
      .slice(skip, skip + limit);
  }

  const query = `
    query GetActiveContests($limit: Int, $skip: Int) {
      contests(
        first: $limit
        skip: $skip
        where: { isActive: true }
        orderBy: createdAt
        orderDirection: desc
      ) {
        id name entryFee maxPlayers playerCount
        prizePool isActive isCompleted createdAt
      }
    }
  `;
  const data = await querySubgraph(query, { limit, skip });
  return data.contests;
}

// ─── getContestById ───────────────────────────────────────────────────────────

export async function getContestById(contestId) {
  if (USE_MOCK) {
    const contest = mockContests.find((c) => c.id === contestId);
    if (!contest) return null;
    return {
      ...contest,
      players: mockPlayers.filter((p) => p.contest.id === contestId),
      winners: mockWinners.filter((w) => w.contest.id === contestId),
      prizes:  mockPrizes.filter((p)  => p.contest.id  === contestId),
    };
  }

  const query = `
    query GetContest($id: ID!) {
      contest(id: $id) {
        id name entryFee maxPlayers playerCount
        prizePool isActive isCompleted createdAt
        players  { address entryFee joinedAt }
        winners  { address rank declaredAt }
        prizes   { winner amount distributedAt }
      }
    }
  `;
  const data = await querySubgraph(query, { id: contestId });
  return data.contest;
}

// ─── getContestsByPlayer ──────────────────────────────────────────────────────

export async function getContestsByPlayer(playerAddress) {
  if (USE_MOCK) {
    return mockPlayers.filter(
      (p) => p.address.toLowerCase() === playerAddress.toLowerCase()
    );
  }

  const query = `
    query GetPlayerContests($address: Bytes!) {
      players(where: { address: $address }) {
        joinedAt entryFee
        contest { id name entryFee prizePool isActive isCompleted }
      }
    }
  `;
  const data = await querySubgraph(query, {
    address: playerAddress.toLowerCase(),
  });
  return data.players;
}

// ─── getPrizesByWinner ────────────────────────────────────────────────────────

export async function getPrizesByWinner(winnerAddress) {
  if (USE_MOCK) {
    return mockPrizes.filter(
      (p) => p.winner.toLowerCase() === winnerAddress.toLowerCase()
    );
  }

  const query = `
    query GetWinnerPrizes($address: Bytes!) {
      prizes(where: { winner: $address }) {
        amount distributedAt
        contest { id name }
      }
    }
  `;
  const data = await querySubgraph(query, {
    address: winnerAddress.toLowerCase(),
  });
  return data.prizes;
}

// ─── getCompletedContests ─────────────────────────────────────────────────────

export async function getCompletedContests(limit = 10) {
  if (USE_MOCK) {
    return mockContests
      .filter((c) => c.isCompleted)
      .slice(0, limit)
      .map((c) => ({
        ...c,
        winners: mockWinners.filter((w) => w.contest.id === c.id),
        prizes:  mockPrizes.filter((p)  => p.contest.id  === c.id),
      }));
  }

  const query = `
    query GetCompleted($limit: Int) {
      contests(
        first: $limit
        where: { isCompleted: true }
        orderBy: createdAt
        orderDirection: desc
      ) {
        id name prizePool playerCount createdAt
        winners { address rank }
        prizes  { winner amount }
      }
    }
  `;
  const data = await querySubgraph(query, { limit });
  return data.contests;
}