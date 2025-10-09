import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_AMOUNT = 101;
const ERR_INVALID_DURATION = 102;
const ERR_INVALID_INTEREST_RATE = 103;
const ERR_INVALID_COLLATERAL = 104;
const ERR_INVALID_QUORUM = 105;
const ERR_PROPOSAL_NOT_FOUND = 107;
const ERR_VOTING_NOT_ENDED = 109;
const ERR_INVALID_MIN_AMOUNT = 110;
const ERR_INVALID_MAX_AMOUNT = 111;
const ERR_PROPOSAL_UPDATE_NOT_ALLOWED = 112;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_MAX_PROPOSALS_EXCEEDED = 114;
const ERR_INVALID_PROPOSAL_TYPE = 115;
const ERR_INVALID_GRACE_PERIOD = 116;
const ERR_INVALID_DESCRIPTION_LEN = 117;
const ERR_INVALID_STATUS = 118;
const ERR_INVALID_VOTING_PERIOD = 119;
const ERR_INVALID_REP_SCORE = 120;
const ERR_AUTHORITY_NOT_SET = 121;
const ERR_INVALID_CURRENCY = 122;
const ERR_INVALID_PENALTY_RATE = 124;
const ERR_INVALID_VOTING_THRESHOLD = 125;

interface Proposal {
  borrower: string;
  amount: number;
  duration: number;
  interestRate: number;
  collateral: number;
  startBlock: number;
  endBlock: number;
  status: string;
  proposalType: string;
  gracePeriod: number;
  description: string;
  currency: string;
  repScore: number;
  penaltyRate: number;
  votingThreshold: number;
}

interface ProposalUpdate {
  updateAmount: number;
  updateDuration: number;
  updateInterestRate: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class DAOGovernanceMock {
  state: {
    nextProposalId: number;
    maxProposals: number;
    proposalFee: number;
    authorityContract: string | null;
    quorumPercentage: number;
    votingPeriod: number;
    minLoanAmount: number;
    maxLoanAmount: number;
    minInterestRate: number;
    maxInterestRate: number;
    minDuration: number;
    maxDuration: number;
    minCollateral: number;
    minRepScore: number;
    minGracePeriod: number;
    maxGracePeriod: number;
    proposals: Map<number, Proposal>;
    proposalsByBorrower: Map<string, number[]>;
    proposalUpdates: Map<number, ProposalUpdate>;
  } = {
    nextProposalId: 0,
    maxProposals: 10000,
    proposalFee: 500,
    authorityContract: null,
    quorumPercentage: 10,
    votingPeriod: 10080,
    minLoanAmount: 1000,
    maxLoanAmount: 1000000,
    minInterestRate: 1,
    maxInterestRate: 20,
    minDuration: 30,
    maxDuration: 365,
    minCollateral: 500,
    minRepScore: 50,
    minGracePeriod: 1,
    maxGracePeriod: 30,
    proposals: new Map(),
    proposalsByBorrower: new Map(),
    proposalUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1BORROWER";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextProposalId: 0,
      maxProposals: 10000,
      proposalFee: 500,
      authorityContract: null,
      quorumPercentage: 10,
      votingPeriod: 10080,
      minLoanAmount: 1000,
      maxLoanAmount: 1000000,
      minInterestRate: 1,
      maxInterestRate: 20,
      minDuration: 30,
      maxDuration: 365,
      minCollateral: 500,
      minRepScore: 50,
      minGracePeriod: 1,
      maxGracePeriod: 30,
      proposals: new Map(),
      proposalsByBorrower: new Map(),
      proposalUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1BORROWER";
    this.stxTransfers = [];
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean | number> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setQuorumPercentage(newQuorum: number): Result<boolean | number> {
    if (newQuorum <= 0 || newQuorum > 100) return { ok: false, value: ERR_INVALID_QUORUM };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.quorumPercentage = newQuorum;
    return { ok: true, value: true };
  }

  setVotingPeriod(newPeriod: number): Result<boolean | number> {
    if (newPeriod <= 0) return { ok: false, value: ERR_INVALID_VOTING_PERIOD };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.votingPeriod = newPeriod;
    return { ok: true, value: true };
  }

  setMinLoanAmount(newMin: number): Result<boolean | number> {
    if (newMin <= 0) return { ok: false, value: ERR_INVALID_MIN_AMOUNT };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.minLoanAmount = newMin;
    return { ok: true, value: true };
  }

  setMaxLoanAmount(newMax: number): Result<boolean | number> {
    if (newMax <= this.state.minLoanAmount) return { ok: false, value: ERR_INVALID_MAX_AMOUNT };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.maxLoanAmount = newMax;
    return { ok: true, value: true };
  }

  setProposalFee(newFee: number): Result<boolean | number> {
    if (newFee < 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.proposalFee = newFee;
    return { ok: true, value: true };
  }

  submitProposal(
    amount: number,
    duration: number,
    interestRate: number,
    collateral: number,
    proposalType: string,
    gracePeriod: number,
    description: string,
    currency: string,
    repScore: number,
    penaltyRate: number,
    votingThreshold: number
  ): Result<number> {
    if (this.state.nextProposalId >= this.state.maxProposals) return { ok: false, value: ERR_MAX_PROPOSALS_EXCEEDED };
    if (amount < this.state.minLoanAmount || amount > this.state.maxLoanAmount) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (duration < this.state.minDuration || duration > this.state.maxDuration) return { ok: false, value: ERR_INVALID_DURATION };
    if (interestRate < this.state.minInterestRate || interestRate > this.state.maxInterestRate) return { ok: false, value: ERR_INVALID_INTEREST_RATE };
    if (collateral < this.state.minCollateral) return { ok: false, value: ERR_INVALID_COLLATERAL };
    if (!["personal", "business", "community"].includes(proposalType)) return { ok: false, value: ERR_INVALID_PROPOSAL_TYPE };
    if (gracePeriod < this.state.minGracePeriod || gracePeriod > this.state.maxGracePeriod) return { ok: false, value: ERR_INVALID_GRACE_PERIOD };
    if (!description || description.length > 500) return { ok: false, value: ERR_INVALID_DESCRIPTION_LEN };
    if (!["STX", "USD", "BTC"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (repScore < this.state.minRepScore) return { ok: false, value: ERR_INVALID_REP_SCORE };
    if (penaltyRate > 100) return { ok: false, value: ERR_INVALID_PENALTY_RATE };
    if (votingThreshold <= 0 || votingThreshold > 100) return { ok: false, value: ERR_INVALID_VOTING_THRESHOLD };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };

    this.stxTransfers.push({ amount: this.state.proposalFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextProposalId;
    const startBlock = this.blockHeight;
    const endBlock = startBlock + this.state.votingPeriod;
    const proposal: Proposal = {
      borrower: this.caller,
      amount,
      duration,
      interestRate,
      collateral,
      startBlock,
      endBlock,
      status: "active",
      proposalType,
      gracePeriod,
      description,
      currency,
      repScore,
      penaltyRate,
      votingThreshold,
    };
    this.state.proposals.set(id, proposal);
    const borrowerProposals = this.state.proposalsByBorrower.get(this.caller) || [];
    borrowerProposals.push(id);
    this.state.proposalsByBorrower.set(this.caller, borrowerProposals);
    this.state.nextProposalId++;
    return { ok: true, value: id };
  }

  getProposal(id: number): Proposal | null {
    return this.state.proposals.get(id) || null;
  }

  updateProposal(id: number, updateAmount: number, updateDuration: number, updateInterestRate: number): Result<boolean | number> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: ERR_PROPOSAL_NOT_FOUND };
    if (proposal.borrower !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (proposal.status !== "active") return { ok: false, value: ERR_PROPOSAL_UPDATE_NOT_ALLOWED };
    if (this.blockHeight >= proposal.endBlock) return { ok: false, value: ERR_VOTING_NOT_ENDED };
    if (updateAmount < this.state.minLoanAmount || updateAmount > this.state.maxLoanAmount) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (updateDuration < this.state.minDuration || updateDuration > this.state.maxDuration) return { ok: false, value: ERR_INVALID_DURATION };
    if (updateInterestRate < this.state.minInterestRate || updateInterestRate > this.state.maxInterestRate) return { ok: false, value: ERR_INVALID_INTEREST_RATE };

    const updated: Proposal = {
      ...proposal,
      amount: updateAmount,
      duration: updateDuration,
      interestRate: updateInterestRate,
      startBlock: this.blockHeight,
    };
    this.state.proposals.set(id, updated);
    this.state.proposalUpdates.set(id, {
      updateAmount,
      updateDuration,
      updateInterestRate,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  closeProposal(id: number): Result<boolean | number> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: ERR_PROPOSAL_NOT_FOUND };
    if (proposal.borrower !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (proposal.status !== "active") return { ok: false, value: ERR_INVALID_STATUS };
    if (this.blockHeight < proposal.endBlock) return { ok: false, value: ERR_VOTING_NOT_ENDED };

    const updated: Proposal = {
      ...proposal,
      status: "closed",
    };
    this.state.proposals.set(id, updated);
    return { ok: true, value: true };
  }

  getProposalCount(): Result<number> {
    return { ok: true, value: this.state.nextProposalId };
  }

  isProposalActive(id: number): boolean {
    const proposal = this.getProposal(id);
    if (!proposal) return false;
    return proposal.status === "active" && this.blockHeight < proposal.endBlock;
  }

  getProposalsByBorrower(borrower: string): number[] {
    return this.state.proposalsByBorrower.get(borrower) || [];
  }
}

describe("DAOGovernanceMock Tests", () => {
  let contract: DAOGovernanceMock;

  beforeEach(() => {
    contract = new DAOGovernanceMock();
    contract.reset();
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2AUTH");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2AUTH");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets quorum percentage successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setQuorumPercentage(15);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.quorumPercentage).toBe(15);
  });

  it("rejects invalid quorum percentage", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setQuorumPercentage(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_QUORUM);
  });

  it("sets voting period successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setVotingPeriod(14400);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.votingPeriod).toBe(14400);
  });

  it("rejects invalid voting period", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setVotingPeriod(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VOTING_PERIOD);
  });

  it("sets min loan amount successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setMinLoanAmount(2000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.minLoanAmount).toBe(2000);
  });

  it("rejects invalid min loan amount", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setMinLoanAmount(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MIN_AMOUNT);
  });

  it("sets max loan amount successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setMaxLoanAmount(2000000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxLoanAmount).toBe(2000000);
  });

  it("rejects invalid max loan amount", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setMaxLoanAmount(500);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MAX_AMOUNT);
  });

  it("sets proposal fee successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setProposalFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.proposalFee).toBe(1000);
  });

  it("rejects invalid proposal fee", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.setProposalFee(-1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_UPDATE_PARAM);
  });

  it("submits proposal successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const proposal = contract.getProposal(0);
    expect(proposal?.amount).toBe(5000);
    expect(proposal?.duration).toBe(90);
    expect(proposal?.interestRate).toBe(5);
    expect(proposal?.collateral).toBe(1000);
    expect(proposal?.proposalType).toBe("personal");
    expect(proposal?.gracePeriod).toBe(7);
    expect(proposal?.description).toBe("Need loan for equipment");
    expect(proposal?.currency).toBe("STX");
    expect(proposal?.repScore).toBe(60);
    expect(proposal?.penaltyRate).toBe(10);
    expect(proposal?.votingThreshold).toBe(50);
    expect(proposal?.status).toBe("active");
    expect(proposal?.startBlock).toBe(0);
    expect(proposal?.endBlock).toBe(10080);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1BORROWER", to: "ST2AUTH" }]);
    expect(contract.getProposalsByBorrower("ST1BORROWER")).toEqual([0]);
  });

  it("rejects proposal submission without authority", () => {
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_SET);
  });

  it("rejects invalid amount in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      500,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("rejects invalid duration in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      20,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DURATION);
  });

  it("rejects invalid interest rate in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      25,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_INTEREST_RATE);
  });

  it("rejects invalid collateral in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      400,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_COLLATERAL);
  });

  it("rejects invalid proposal type", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "invalid",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROPOSAL_TYPE);
  });

  it("rejects invalid grace period in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      35,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_GRACE_PERIOD);
  });

  it("rejects invalid description length in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const longDesc = "a".repeat(501);
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      longDesc,
      "STX",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION_LEN);
  });

  it("rejects invalid currency in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "ETH",
      60,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CURRENCY);
  });

  it("rejects invalid rep score in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      40,
      10,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_REP_SCORE);
  });

  it("rejects invalid penalty rate in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      110,
      50
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PENALTY_RATE);
  });

  it("rejects invalid voting threshold in proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      0
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VOTING_THRESHOLD);
  });

  it("rejects max proposals exceeded", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.state.maxProposals = 1;
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    const result = contract.submitProposal(
      6000,
      120,
      6,
      1200,
      "business",
      10,
      "Business expansion",
      "USD",
      70,
      15,
      60
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_PROPOSALS_EXCEEDED);
  });

  it("updates proposal successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    const result = contract.updateProposal(0, 6000, 120, 6);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.amount).toBe(6000);
    expect(proposal?.duration).toBe(120);
    expect(proposal?.interestRate).toBe(6);
    const update = contract.state.proposalUpdates.get(0);
    expect(update?.updateAmount).toBe(6000);
    expect(update?.updateDuration).toBe(120);
    expect(update?.updateInterestRate).toBe(6);
    expect(update?.updater).toBe("ST1BORROWER");
  });

  it("rejects update for non-existent proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.updateProposal(99, 6000, 120, 6);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROPOSAL_NOT_FOUND);
  });

  it("rejects update by non-borrower", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.caller = "ST2OTHER";
    const result = contract.updateProposal(0, 6000, 120, 6);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects update after voting ended", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.blockHeight = 10080;
    const result = contract.updateProposal(0, 6000, 120, 6);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_VOTING_NOT_ENDED);
  });

  it("closes proposal successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.blockHeight = 10080;
    const result = contract.closeProposal(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.status).toBe("closed");
  });

  it("rejects close for non-existent proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.closeProposal(99);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROPOSAL_NOT_FOUND);
  });

  it("rejects close by non-borrower", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.blockHeight = 10080;
    contract.caller = "ST2OTHER";
    const result = contract.closeProposal(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects close before voting ended", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.blockHeight = 10079;
    const result = contract.closeProposal(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_VOTING_NOT_ENDED);
  });

  it("rejects close for non-active proposal", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.blockHeight = 10080;
    contract.closeProposal(0);
    const result = contract.closeProposal(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STATUS);
  });

  it("gets proposal count correctly", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.submitProposal(
      6000,
      120,
      6,
      1200,
      "business",
      10,
      "Business expansion",
      "USD",
      70,
      15,
      60
    );
    const result = contract.getProposalCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks if proposal is active correctly", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    expect(contract.isProposalActive(0)).toBe(true);
    contract.blockHeight = 10080;
    expect(contract.isProposalActive(0)).toBe(false);
  });

  it("gets proposals by borrower correctly", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.submitProposal(
      5000,
      90,
      5,
      1000,
      "personal",
      7,
      "Need loan for equipment",
      "STX",
      60,
      10,
      50
    );
    contract.submitProposal(
      6000,
      120,
      6,
      1200,
      "business",
      10,
      "Business expansion",
      "USD",
      70,
      15,
      60
    );
    expect(contract.getProposalsByBorrower("ST1BORROWER")).toEqual([0, 1]);
    expect(contract.getProposalsByBorrower("ST2OTHER")).toEqual([]);
  });

  it("parses proposal parameters with Clarity types", () => {
    const desc = stringUtf8CV("Test description");
    const ptype = stringAsciiCV("personal");
    const amount = uintCV(5000);
    expect(desc.value).toBe("Test description");
    expect(ptype.value).toBe("personal");
    expect(amount.value).toEqual(BigInt(5000));
  });
});