import { describe, it, expect, beforeEach } from "vitest";

const ERR_NOT_AUTHORIZED = 401;
const ERR_PAUSED = 402;
const ERR_ZERO_AMOUNT = 403;
const ERR_INSUFFICIENT_SHARES = 404;
const ERR_INSUFFICIENT_BALANCE = 405;
const ERR_INVALID_FEE_RATE = 406;
const ERR_MIN_DEPOSIT_TOO_LOW = 407;
const ERR_AUTHORITY_ALREADY_SET = 408;
const ERR_ZERO_TOTAL_SHARES = 411;

interface Result<T> {
  ok: boolean;
  value: T;
}

class TreasuryMock {
  state = {
    contractOwner: "ST1OWNER",
    authorityContract: null as string | null,
    paused: false,
    minDeposit: 1000000n,
    withdrawFeeBps: 0n,
    totalShares: 0n,
    shares: new Map<string, bigint>(),
    allowedDisbursers: new Map<string, boolean>(),
    stxBalance: 0n,
  };

  caller = "ST1CALLER";
  contractCaller = this.caller;

  deposits: Array<{from: string; amount: bigint; shares: bigint}> = [];
  withdrawals: Array<{from: string; amount: bigint; shares: bigint; fee: bigint}> = [];
  disbursements: Array<{amount: bigint; to: string}> = [];

  private isAuthorized(): boolean {
    return this.contractCaller === this.state.contractOwner || this.state.authorityContract === this.contractCaller;
  }

  validateAmount(amount: bigint): Result<boolean> {
    return amount > 0n ? {ok: true, value: true} : {ok: false, value: ERR_ZERO_AMOUNT};
  }

  validateShares(shares: bigint): Result<boolean> {
    return shares > 0n ? {ok: true, value: true} : {ok: false, value: ERR_ZERO_AMOUNT};
  }

  previewDeposit(amount: bigint): bigint | number {
    if (amount <= 0n) return ERR_ZERO_AMOUNT;
    if (this.state.stxBalance === 0n) return amount;
    return this.state.totalShares * amount / this.state.stxBalance;
  }

  previewWithdraw(shares: bigint): bigint | number {
    if (shares <= 0n) return ERR_ZERO_AMOUNT;
    if (this.state.totalShares === 0n) return 0n;
    return shares * this.state.stxBalance / this.state.totalShares;
  }

  setAuthority(newAuthority: string): Result<boolean> {
    if (this.contractCaller !== this.state.contractOwner) return {ok: false, value: ERR_NOT_AUTHORIZED};
    if (this.state.authorityContract !== null) return {ok: false, value: ERR_AUTHORITY_ALREADY_SET};
    this.state.authorityContract = newAuthority;
    return {ok: true, value: true};
  }

  setPaused(isPaused: boolean): Result<boolean> {
    if (!this.isAuthorized()) return {ok: false, value: ERR_NOT_AUTHORIZED};
    this.state.paused = isPaused;
    return {ok: true, value: true};
  }

  setMinDeposit(newMin: bigint): Result<boolean> {
    if (!this.isAuthorized()) return {ok: false, value: ERR_NOT_AUTHORIZED};
    this.state.minDeposit = newMin;
    return {ok: true, value: true};
  }

  setWithdrawFeeBps(newFee: bigint): Result<boolean> {
    if (!this.isAuthorized()) return {ok: false, value: ERR_NOT_AUTHORIZED};
    if (newFee > 1000n) return {ok: false, value: ERR_INVALID_FEE_RATE};
    this.state.withdrawFeeBps = newFee;
    return {ok: true, value: true};
  }

  setAllowedDisburser(disburser: string, allowed: boolean): Result<boolean> {
    if (!this.isAuthorized()) return {ok: false, value: ERR_NOT_AUTHORIZED};
    this.state.allowedDisbursers.set(disburser, allowed);
    return {ok: true, value: true};
  }

  deposit(amount: bigint): Result<bigint> {
    if (this.state.paused) return {ok: false, value: ERR_PAUSED};
    if (amount < this.state.minDeposit) return {ok: false, value: ERR_MIN_DEPOSIT_TOO_LOW};
    if (amount <= 0n) return {ok: false, value: ERR_ZERO_AMOUNT};
    const sharesToMint = this.previewDeposit(amount);
    if (typeof sharesToMint === "number") return {ok: false, value: sharesToMint};
    this.state.stxBalance += amount;
    const current = this.state.shares.get(this.caller) || 0n;
    this.state.shares.set(this.caller, current + sharesToMint);
    this.state.totalShares += sharesToMint;
    this.deposits.push({from: this.caller, amount, shares: sharesToMint});
    return {ok: true, value: sharesToMint};
  }

  withdraw(shares: bigint): Result<bigint> {
    if (this.state.paused) return {ok: false, value: ERR_PAUSED};
    if (shares <= 0n) return {ok: false, value: ERR_ZERO_AMOUNT};
    const userShares = this.state.shares.get(this.caller) || 0n;
    if (userShares < shares) return {ok: false, value: ERR_INSUFFICIENT_SHARES};
    if (this.state.totalShares === 0n) return {ok: false, value: ERR_ZERO_TOTAL_SHARES};
    const amountRaw = this.previewWithdraw(shares) as bigint;
    const fee = amountRaw * this.state.withdrawFeeBps / 10000n;
    const amountOut = amountRaw - fee;
    this.state.shares.set(this.caller, userShares - shares);
    this.state.totalShares -= shares;
    this.state.stxBalance -= amountOut;
    this.withdrawals.push({from: this.caller, amount: amountOut, shares, fee});
    return {ok: true, value: amountOut};
  }

  disburse(amount: bigint, to: string): Result<boolean> {
    if (!(this.state.allowedDisbursers.get(this.contractCaller) ?? false)) return {ok: false, value: ERR_NOT_AUTHORIZED};
    if (amount <= 0n) return {ok: false, value: ERR_ZERO_AMOUNT};
    if (this.state.stxBalance < amount) return {ok: false, value: ERR_INSUFFICIENT_BALANCE};
    this.state.stxBalance -= amount;
    this.disbursements.push({amount, to});
    return {ok: true, value: true};
  }

  reset() {
    this.state = {
      contractOwner: "ST1OWNER",
      authorityContract: null,
      paused: false,
      minDeposit: 1000000n,
      withdrawFeeBps: 0n,
      totalShares: 0n,
      shares: new Map(),
      allowedDisbursers: new Map(),
      stxBalance: 0n,
    };
    this.caller = "ST1CALLER";
    this.contractCaller = this.caller;
    this.deposits = [];
    this.withdrawals = [];
    this.disbursements = [];
  }
}

describe("Treasury", () => {
  let contract: TreasuryMock;

  beforeEach(() => {
    contract = new TreasuryMock();
    contract.reset();
  });

  it("sets authority successfully by owner", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    const result = contract.setAuthority("ST2AUTH");
    expect(result.ok).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2AUTH");
  });

  it("rejects authority set by non-owner", () => {
    const result = contract.setAuthority("ST2AUTH");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects second authority set", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    contract.setAuthority("ST2AUTH");
    const result = contract.setAuthority("ST3AUTH");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_ALREADY_SET);
  });

  it("deposits successfully first deposit", () => {
    const amount = 10000000n;
    const result = contract.deposit(amount);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(amount);
    expect(contract.state.stxBalance).toBe(amount);
    expect(contract.state.totalShares).toBe(amount);
    expect(contract.state.shares.get("ST1CALLER")).toBe(amount);
    expect(contract.deposits.length).toBe(1);
  });

  it("deposits successfully second deposit same price", () => {
    contract.deposit(10000000n);
    const amount = 10000000n;
    const result = contract.deposit(amount);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(10000000n);
    expect(contract.state.stxBalance).toBe(20000000n);
    expect(contract.state.totalShares).toBe(20000000n);
  });

  it("withdraws full amount when no fee", () => {
    contract.deposit(10000000n);
    const shares = 10000000n;
    const result = contract.withdraw(shares);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(10000000n);
    expect(contract.state.stxBalance).toBe(0n);
    expect(contract.state.totalShares).toBe(0n);
  });

  it("withdraws with fee correctly calculated fee", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    contract.setWithdrawFeeBps(500n);
    contract.caller = "ST1CALLER";
    contract.contractCaller = "ST1CALLER";
    contract.deposit(10000000n);
    contract.state.stxBalance += 2000000n;
    const result = contract.withdraw(10000000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(11400000n); // 12M * 0.95 after fee
    expect(contract.withdrawals[0].fee).toBe(600000n);
  });

  it("prevents withdraw when insufficient shares", () => {
    contract.deposit(5000000n);
    const result = contract.withdraw(10000000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_SHARES);
  });

  it("disburses when allowed", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    contract.setAllowedDisburser("STGOV", true);
    contract.caller = "ST1CALLER";
    contract.contractCaller = "STGOV";
    contract.deposit(10000000n);
    const result = contract.disburse(4000000n, "STBORROWER");
    expect(result.ok).toBe(true);
    expect(contract.state.stxBalance).toBe(6000000n);
    expect(contract.disbursements.length).toBe(1);
  });

  it("rejects disburse when not allowed", () => {
    contract.deposit(10000000n);
    const result = contract.disburse(4000000n, "STBORROWER");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("prevents deposit when paused", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    contract.setPaused(true);
    contract.caller = "ST1CALLER";
    contract.contractCaller = "ST1CALLER";
    const result = contract.deposit(10000000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PAUSED);
  });

  it("respects min deposit", () => {
    contract.caller = "ST1OWNER";
    contract.contractCaller = "ST1OWNER";
    contract.setMinDeposit(5000000n);
    contract.caller = "ST1CALLER";
    contract.contractCaller = "ST1CALLER";
    const result = contract.deposit(4000000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MIN_DEPOSIT_TOO_LOW);
  });

  it("preview-deposit matches actual mint", () => {
    const amount = 15000000n;
    const preview = contract.previewDeposit(amount);
    const result = contract.deposit(amount);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(preview as bigint);
  });

  it("preview-withdraw matches actual", () => {
    contract.deposit(10000000n);
    const shares = 5000000n;
    const preview = contract.previewWithdraw(shares);
    const result = contract.withdraw(shares);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(preview as bigint);
  });

  it("share price increases with external interest", () => {
    contract.deposit(10000000n);
    contract.state.stxBalance += 5000000n;
    const result = contract.withdraw(10000000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(15000000n);
  });

  it("multiple depositors maintain correct shares", () => {
    contract.deposit(10000000n);
    contract.caller = "ST2USER";
    contract.contractCaller = "ST2USER";
    const result = contract.deposit(20000000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(20000000n);
    expect(contract.state.totalShares).toBe(30000000n);
    expect(contract.state.shares.get("ST1CALLER")).toBe(10000000n);
    expect(contract.state.shares.get("ST2USER")).toBe(20000000n);
  });
});