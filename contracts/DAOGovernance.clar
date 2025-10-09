(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-AMOUNT u101)
(define-constant ERR-INVALID-DURATION u102)
(define-constant ERR-INVALID-INTEREST-RATE u103)
(define-constant ERR-INVALID-COLLATERAL u104)
(define-constant ERR-INVALID-QUORUM u105)
(define-constant ERR-PROPOSAL-ALREADY-EXISTS u106)
(define-constant ERR-PROPOSAL-NOT-FOUND u107)
(define-constant ERR-INVALID-START-BLOCK u108)
(define-constant ERR-VOTING-NOT-ENDED u109)
(define-constant ERR-INVALID-MIN-AMOUNT u110)
(define-constant ERR-INVALID-MAX-AMOUNT u111)
(define-constant ERR-PROPOSAL-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-PROPOSALS-EXCEEDED u114)
(define-constant ERR-INVALID-PROPOSAL-TYPE u115)
(define-constant ERR-INVALID-GRACE-PERIOD u116)
(define-constant ERR-INVALID-DESCRIPTION-LEN u117)
(define-constant ERR-INVALID-STATUS u118)
(define-constant ERR-INVALID-VOTING-PERIOD u119)
(define-constant ERR-INVALID-REP-SCORE u120)
(define-constant ERR-AUTHORITY-NOT-SET u121)
(define-constant ERR-INVALID-CURRENCY u122)
(define-constant ERR-INVALID-REP-THRESHOLD u123)
(define-constant ERR-INVALID-PENALTY-RATE u124)
(define-constant ERR-INVALID-VOTING-THRESHOLD u125)

(define-data-var next-proposal-id uint u0)
(define-data-var max-proposals uint u10000)
(define-data-var proposal-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-data-var quorum-percentage uint u10)
(define-data-var voting-period uint u10080)
(define-data-var min-loan-amount uint u1000)
(define-data-var max-loan-amount uint u1000000)
(define-data-var min-interest-rate uint u1)
(define-data-var max-interest-rate uint u20)
(define-data-var min-duration uint u30)
(define-data-var max-duration uint u365)
(define-data-var min-collateral uint u500)
(define-data-var min-rep-score uint u50)
(define-data-var min-grace-period uint u1)
(define-data-var max-grace-period uint u30)

(define-map proposals
  uint
  {
    borrower: principal,
    amount: uint,
    duration: uint,
    interest-rate: uint,
    collateral: uint,
    start-block: uint,
    end-block: uint,
    status: (string-ascii 20),
    proposal-type: (string-ascii 50),
    grace-period: uint,
    description: (string-utf8 500),
    currency: (string-ascii 10),
    rep-score: uint,
    penalty-rate: uint,
    voting-threshold: uint
  }
)

(define-map proposals-by-borrower
  principal
  (list 100 uint)
)

(define-map proposal-updates
  uint
  {
    update-amount: uint,
    update-duration: uint,
    update-interest-rate: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-proposal (id uint))
  (map-get? proposals id)
)

(define-read-only (get-proposal-updates (id uint))
  (map-get? proposal-updates id)
)

(define-read-only (get-proposals-by-borrower (borrower principal))
  (default-to (list) (map-get? proposals-by-borrower borrower))
)

(define-private (validate-amount (amount uint))
  (if (and (>= amount (var-get min-loan-amount)) (<= amount (var-get max-loan-amount)))
      (ok true)
      (err ERR-INVALID-AMOUNT))
)

(define-private (validate-duration (duration uint))
  (if (and (>= duration (var-get min-duration)) (<= duration (var-get max-duration)))
      (ok true)
      (err ERR-INVALID-DURATION))
)

(define-private (validate-interest-rate (rate uint))
  (if (and (>= rate (var-get min-interest-rate)) (<= rate (var-get max-interest-rate)))
      (ok true)
      (err ERR-INVALID-INTEREST-RATE))
)

(define-private (validate-collateral (collateral uint))
  (if (>= collateral (var-get min-collateral))
      (ok true)
      (err ERR-INVALID-COLLATERAL))
)

(define-private (validate-grace-period (period uint))
  (if (and (>= period (var-get min-grace-period)) (<= period (var-get max-grace-period)))
      (ok true)
      (err ERR-INVALID-GRACE-PERIOD))
)

(define-private (validate-description (desc (string-utf8 500)))
  (if (and (> (len desc) u0) (<= (len desc) u500))
      (ok true)
      (err ERR-INVALID-DESCRIPTION-LEN))
)

(define-private (validate-currency (cur (string-ascii 10)))
  (if (or (is-eq cur "STX") (is-eq cur "USD") (is-eq cur "BTC"))
      (ok true)
      (err ERR-INVALID-CURRENCY))
)

(define-private (validate-rep-score (score uint))
  (if (>= score (var-get min-rep-score))
      (ok true)
      (err ERR-INVALID-REP-SCORE))
)

(define-private (validate-penalty-rate (rate uint))
  (if (<= rate u100)
      (ok true)
      (err ERR-INVALID-PENALTY-RATE))
)

(define-private (validate-voting-threshold (threshold uint))
  (if (and (> threshold u0) (<= threshold u100))
      (ok true)
      (err ERR-INVALID-VOTING-THRESHOLD))
)

(define-private (validate-proposal-type (ptype (string-ascii 50)))
  (if (or (is-eq ptype "personal") (is-eq ptype "business") (is-eq ptype "community"))
      (ok true)
      (err ERR-INVALID-PROPOSAL-TYPE))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-NOT-AUTHORIZED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-quorum-percentage (new-quorum uint))
  (begin
    (asserts! (and (> new-quorum u0) (<= new-quorum u100)) (err ERR-INVALID-QUORUM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set quorum-percentage new-quorum)
    (ok true)
  )
)

(define-public (set-voting-period (new-period uint))
  (begin
    (asserts! (> new-period u0) (err ERR-INVALID-VOTING-PERIOD))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set voting-period new-period)
    (ok true)
  )
)

(define-public (set-min-loan-amount (new-min uint))
  (begin
    (asserts! (> new-min u0) (err ERR-INVALID-MIN-AMOUNT))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set min-loan-amount new-min)
    (ok true)
  )
)

(define-public (set-max-loan-amount (new-max uint))
  (begin
    (asserts! (> new-max (var-get min-loan-amount)) (err ERR-INVALID-MAX-AMOUNT))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set max-loan-amount new-max)
    (ok true)
  )
)

(define-public (set-proposal-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set proposal-fee new-fee)
    (ok true)
  )
)

(define-public (submit-proposal
  (amount uint)
  (duration uint)
  (interest-rate uint)
  (collateral uint)
  (proposal-type (string-ascii 50))
  (grace-period uint)
  (description (string-utf8 500))
  (currency (string-ascii 10))
  (rep-score uint)
  (penalty-rate uint)
  (voting-threshold uint)
)
  (let (
        (next-id (var-get next-proposal-id))
        (current-max (var-get max-proposals))
        (authority (var-get authority-contract))
        (borrower tx-sender)
        (start-block block-height)
        (end-block (+ start-block (var-get voting-period)))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-PROPOSALS-EXCEEDED))
    (try! (validate-amount amount))
    (try! (validate-duration duration))
    (try! (validate-interest-rate interest-rate))
    (try! (validate-collateral collateral))
    (try! (validate-proposal-type proposal-type))
    (try! (validate-grace-period grace-period))
    (try! (validate-description description))
    (try! (validate-currency currency))
    (try! (validate-rep-score rep-score))
    (try! (validate-penalty-rate penalty-rate))
    (try! (validate-voting-threshold voting-threshold))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-SET))))
      (try! (stx-transfer? (var-get proposal-fee) tx-sender authority-recipient))
    )
    (map-set proposals next-id
      {
        borrower: borrower,
        amount: amount,
        duration: duration,
        interest-rate: interest-rate,
        collateral: collateral,
        start-block: start-block,
        end-block: end-block,
        status: "active",
        proposal-type: proposal-type,
        grace-period: grace-period,
        description: description,
        currency: currency,
        rep-score: rep-score,
        penalty-rate: penalty-rate,
        voting-threshold: voting-threshold
      }
    )
    (map-set proposals-by-borrower borrower
      (unwrap! (as-max-len? (append (get-proposals-by-borrower borrower) next-id) u100) (err ERR-NOT-AUTHORIZED))
    )
    (var-set next-proposal-id (+ next-id u1))
    (print { event: "proposal-submitted", id: next-id, borrower: borrower })
    (ok next-id)
  )
)

(define-public (update-proposal
  (proposal-id uint)
  (update-amount uint)
  (update-duration uint)
  (update-interest-rate uint)
)
  (let ((proposal (map-get? proposals proposal-id)))
    (match proposal
      p
        (begin
          (asserts! (is-eq (get borrower p) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (is-eq (get status p) "active") (err ERR-PROPOSAL-UPDATE-NOT-ALLOWED))
          (asserts! (< block-height (get end-block p)) (err ERR-VOTING-NOT-ENDED))
          (try! (validate-amount update-amount))
          (try! (validate-duration update-duration))
          (try! (validate-interest-rate update-interest-rate))
          (map-set proposals proposal-id
            (merge p {
              amount: update-amount,
              duration: update-duration,
              interest-rate: update-interest-rate,
              start-block: block-height
            })
          )
          (map-set proposal-updates proposal-id
            {
              update-amount: update-amount,
              update-duration: update-duration,
              update-interest-rate: update-interest-rate,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "proposal-updated", id: proposal-id })
          (ok true)
        )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (close-proposal (proposal-id uint))
  (let ((proposal (map-get? proposals proposal-id)))
    (match proposal
      p
        (begin
          (asserts! (is-eq (get borrower p) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (is-eq (get status p) "active") (err ERR-INVALID-STATUS))
          (asserts! (>= block-height (get end-block p)) (err ERR-VOTING-NOT-ENDED))
          (map-set proposals proposal-id
            (merge p { status: "closed" })
          )
          (print { event: "proposal-closed", id: proposal-id })
          (ok true)
        )
      (err ERR-PROPOSAL-NOT-FOUND)
    )
  )
)

(define-public (get-proposal-count)
  (ok (var-get next-proposal-id))
)

(define-read-only (is-proposal-active (id uint))
  (match (get-proposal id)
    p (and (is-eq (get status p) "active") (< block-height (get end-block p)))
    false
  )
)