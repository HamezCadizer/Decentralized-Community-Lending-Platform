(define-constant ERR-NOT-AUTHORIZED u401)
(define-constant ERR-PAUSED u402)
(define-constant ERR-ZERO-AMOUNT u403)
(define-constant ERR-INSUFFICIENT-SHARES u404)
(define-constant ERR-INSUFFICIENT-BALANCE u405)
(define-constant ERR-INVALID-FEE-RATE u406)
(define-constant ERR-MIN-DEPOSIT-TOO-LOW u407)
(define-constant ERR-AUTHORITY-ALREADY-SET u408)
(define-constant ERR-AUTHORITY-NOT-SET u409)
(define-constant ERR-INVALID-PRINCIPAL u410)
(define-constant ERR-ZERO-TOTAL-SHARES u411)
(define-constant BPS-DENOM u10000)

(define-data-var contract-owner principal tx-sender)
(define-data-var authority-contract (optional principal) none)
(define-data-var paused bool false)
(define-data-var min-deposit-amount uint u1000000)
(define-data-var withdraw-fee-bps uint u0)
(define-data-var total-shares uint u0)
(define-map shares principal uint)
(define-map allowed-disbursers principal bool)

(define-private (is-authorized)
  (or (is-eq contract-caller (var-get contract-owner))
       (match (var-get authority-contract) auth (is-eq contract-caller auth) false)))

(define-private (validate-amount (amount uint))
  (if (> amount u0) (ok true) (err ERR-ZERO-AMOUNT)))

(define-private (validate-shares (shares uint))
  (if (> shares u0) (ok true) (err ERR-ZERO-SHARES)))

(define-private (validate-fee-rate (rate uint))
  (if (<= rate u1000) (ok true) (err ERR-INVALID-FEE-RATE)))

(define-private (validate-principal (p principal))
  (if (is-eq p 'SP000000000000000000002Q6VF78) (err ERR-INVALID-PRINCIPAL) (ok true)))

(define-read-only (get-contract-balance)
  (stx-get-balance (as-contract tx-sender)))

(define-read-only (get-total-shares)
  (var-get total-shares))

(define-read-only (get-user-shares (who principal))
  (default-to u0 (map-get? shares who)))

(define-read-only (get-paused)
  (var-get paused))

(define-read-only (get-min-deposit-amount)
  (var-get min-deposit-amount))

(define-read-only (get-withdraw-fee-bps)
  (var-get withdraw-fee-bps))

(define-read-only (get-authority)
  (var-get authority-contract))

(define-read-only (is-disburser-allowed (who principal))
  (default-to false (map-get? allowed-disbursers who)))

(define-read-only (preview-deposit (amount uint))
  (let ((current-balance (get-contract-balance))
        (ts (var-get total-shares)))
    (ok (if (is-eq ts u0)
          amount
          (/ (* amount ts) current-balance)))))

(define-read-only (preview-withdraw (shares uint))
  (let ((current-balance (get-contract-balance))
        (ts (var-get total-shares)))
    (ok (if (is-eq ts u0)
          u0
          (/ (* shares current-balance) ts)))))

(define-public (set-authority (new-authority principal))
  (begin
    (asserts! (is-eq contract-caller (var-get contract-owner)) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-ALREADY-SET))
    (try! (validate-principal new-authority))
    (var-set authority-contract (some new-authority))
    (ok true)))

(define-public (set-paused (is-paused bool))
  (begin
    (asserts! (is-authorized) (err ERR-NOT-AUTHORIZED))
    (var-set paused is-paused)
    (ok true)))

(define-public (set-min-deposit-amount (new-min uint))
  (begin
    (asserts! (is-authorized) (err ERR-NOT-AUTHORIZED))
    (var-set min-deposit-amount new-min)
    (ok true)))

(define-public (set-withdraw-fee-bps (new-fee uint))
  (begin
    (asserts! (is-authorized) (err ERR-NOT-AUTHORIZED))
    (try! (validate-fee-rate new-fee))
    (var-set withdraw-fee-bps new-fee)
    (ok true)))

(define-public (set-allowed-disburser (disburser principal) (allowed bool))
  (begin
    (asserts! (is-authorized) (err ERR-NOT-AUTHORIZED))
    (map-set allowed-disbursers disburser allowed)
    (ok true)))

(define-public (deposit (amount uint))
  (let ((sender tx-sender)
        (current-balance (get-contract-balance))
        (ts (var-get total-shares))
        (min-dep (var-get min-deposit-amount)))
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (try! (validate-amount amount))
    (asserts! (>= amount min-dep) (err ERR-MIN-DEPOSIT-TOO-LOW))
    (let ((shares-to-mint (unwrap! (preview-deposit amount) (err ERR-ZERO-TOTAL-SHARES))))
      (try! (stx-transfer? amount sender (as-contract tx-sender)))
      (let ((user-current (default-to u0 (map-get? shares sender))))
        (map-set shares sender (+ user-current shares-to-mint))
        (var-set total-shares (+ ts shares-to-mint))
        (print {type: "Deposit", user: sender, amount: amount, shares: shares-to-mint, total-shares: (var-get total-shares)})
        (ok shares-to-mint)))))

(define-public (withdraw (shares uint))
  (let ((sender tx-sender)
        (user-shares (default-to u0 (map-get? shares sender)))
        (ts (var-get total-shares))
        (current-balance (get-contract-balance)))
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (try! (validate-shares shares))
    (asserts! (>= user-shares shares) (err ERR-INSUFFICIENT-SHARES))
    (asserts! (> ts u0) (err ERR-ZERO-TOTAL-SHARES))
    (let ((amount-raw (/ (* shares current-balance) ts))
          (fee (/ (* amount-raw (var-get withdraw-fee-bps)) BPS-DENOM))
          (amount-out (- amount-raw fee)))
      (map-set shares sender (- user-shares shares))
      (var-set total-shares (- ts shares))
      (as-contract (stx-transfer? amount-out tx-sender sender))
      (print {type: "Withdraw", user: sender, shares: shares, amount: amount-out, fee: fee})
      (ok amount-out))))

(define-public (disburse (amount uint) (recipient principal))
  (begin
    (asserts! (default-to false (map-get? allowed-disbursers contract-caller)) (err ERR-NOT-AUTHORIZED))
    (try! (validate-amount amount))
    (let ((current-balance (get-contract-balance)))
      (asserts! (>= current-balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (as-contract (stx-transfer? amount tx-sender recipient))
      (print {type: "Disburse", amount: amount, recipient: recipient})
      (ok true))))